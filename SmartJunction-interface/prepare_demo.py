"""Prepare the local dashboard using the final MOBESE v3 cell of SmartJunction_Project."""

import csv
import json
import os
import subprocess
from collections import deque
from contextlib import chdir
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4


PROJECT = Path(__file__).resolve().parent
FPS = 30
CLIP_START = 15
CLIP_LENGTH = 25
WIDTH, HEIGHT = 1920, 1080
SIZES = (1280, 640)
CONFIDENCE = 0.15
OVERLAP = 0.5
CONTAINMENT = 0.85
ROI = [(0, 0), (1, 0), (1, 0.85), (0.88, 1), (0, 1)]
LOW, HIGH = 12, 25
SMOOTH, HOLD = 30, 90
LEVELS = ("Düşük", "Orta", "Yüksek")
GREEN = (20, 40, 60)


def density_level(average):
    return int(average > LOW) + int(average > HIGH)


class DensityDecision:
    def __init__(self, hold_frames, initial_level=None):
        self.hold_frames = hold_frames
        self.active = self.candidate = initial_level
        self.consecutive = 0

    def update(self, average):
        proposed = density_level(average)
        if self.active is None or proposed == self.active:
            self.active = self.candidate = proposed
            self.consecutive = 0
        else:
            self.consecutive = self.consecutive + 1 if proposed == self.candidate else 1
            self.candidate = proposed
            if self.consecutive >= self.hold_frames:
                self.active, self.consecutive = self.candidate, 0
        return self.active


def decision_series(counts):
    window = deque(maxlen=SMOOTH)
    averages = []
    for count in counts:
        window.append(count)
        averages.append(sum(window) / len(window))

    if not averages:
        return [], []
    initial_level = density_level(averages[min(SMOOTH, len(averages) - 1)])
    decision = DensityDecision(HOLD, initial_level)
    return averages, [decision.update(average) for average in averages]


def fitted_video_area(source_width, source_height):
    scale = min(WIDTH / source_width, HEIGHT / source_height)
    width, height = (max(2, int(size * scale) // 2 * 2) for size in (source_width, source_height))
    left, top = (WIDTH - width) // 2, (HEIGHT - height) // 2
    return left, top, width, height


def prepare_clip(source, destination, cv2, get_ffmpeg_exe):
    capture = cv2.VideoCapture(str(source))
    try:
        source_width = int(capture.get(cv2.CAP_PROP_FRAME_WIDTH))
        source_height = int(capture.get(cv2.CAP_PROP_FRAME_HEIGHT))
        if not capture.isOpened() or not source_width or not source_height:
            raise RuntimeError(f"Video açılamadı: {source}")
    finally:
        capture.release()

    left, top, width, height = fitted_video_area(source_width, source_height)
    filters = f"scale={width}:{height},pad={WIDTH}:{HEIGHT}:{left}:{top}:black"
    subprocess.run([
        get_ffmpeg_exe(), "-y", "-loglevel", "error", "-ss", str(CLIP_START),
        "-t", str(CLIP_LENGTH), "-i", str(source), "-vf", filters, "-r", str(FPS),
        "-c:v", "libx264", "-preset", "ultrafast", "-crf", "20", "-an",
        "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(destination),
    ], check=True)
    return [(left + int(x * width), top + int(y * height)) for x, y in ROI]


def suppress_nested(boxes):
    areas = [(right - left) * (bottom - top) for left, top, right, bottom in boxes]
    keep = [True] * len(boxes)
    for i, (left, top, right, bottom) in enumerate(boxes):
        for j, (other_left, other_top, other_right, other_bottom) in enumerate(boxes):
            if i == j or not keep[j] or areas[i] >= areas[j]:
                continue
            width = max(0, min(right, other_right) - max(left, other_left))
            height = max(0, min(bottom, other_bottom) - max(top, other_top))
            if width * height / max(areas[i], 1) > CONTAINMENT:
                keep[i] = False
                break
    return [box for box, retained in zip(boxes, keep) if retained]


def detect_frame(frame, mask, model, torch, nms):
    boxes, scores = [], []
    for size in SIZES:
        result = model.predict(
            frame, imgsz=size, conf=CONFIDENCE, iou=OVERLAP, device="cpu", verbose=False,
        )[0]
        boxes.extend(result.boxes.xyxy.tolist())
        scores.extend(result.boxes.conf.tolist())

    if boxes:
        selected = nms(torch.tensor(boxes), torch.tensor(scores), OVERLAP).tolist()
        boxes = suppress_nested([boxes[index] for index in selected])

    height, width = mask.shape
    frame_boxes = []
    for left, top, right, bottom in boxes:
        x = min(max(int((left + right) / 2), 0), width - 1)
        y = min(max(int((top + bottom) / 2), 0), height - 1)
        frame_boxes.append([int(left), int(top), int(right), int(bottom), bool(mask[y, x])])
    return frame_boxes


def count_frames(clip, polygon, model, cv2, np, torch, nms):
    mask = np.zeros((HEIGHT, WIDTH), np.uint8)
    cv2.fillPoly(mask, [np.array(polygon, dtype=np.int32)], 255)
    capture = cv2.VideoCapture(str(clip))
    frames = []
    try:
        while True:
            ok, frame = capture.read()
            if not ok:
                break

            frames.append(detect_frame(frame, mask, model, torch, nms))
            if len(frames) % 75 == 0:
                print(f"İşlenen kare: {len(frames)}/{CLIP_LENGTH * FPS}", flush=True)
    finally:
        capture.release()

    if len(frames) != CLIP_LENGTH * FPS:
        raise RuntimeError(f"Beklenen {CLIP_LENGTH * FPS} kare yerine {len(frames)} kare okundu.")
    return frames


def main():
    os.environ.setdefault("YOLO_CONFIG_DIR", str(PROJECT / ".ultralytics"))
    os.environ.setdefault("MPLCONFIGDIR", str(PROJECT / ".matplotlib"))
    os.environ.setdefault("YOLO_AUTOINSTALL", "false")

    import cv2
    import numpy as np
    import torch
    from imageio_ffmpeg import get_ffmpeg_exe
    from torchvision.ops import nms
    from ultralytics import YOLO, settings

    settings.update({"sync": False})
    torch.set_num_threads(min(4, os.cpu_count() or 1))
    with chdir(PROJECT):
        data_directory = Path("panel/data")
        data_directory.mkdir(parents=True, exist_ok=True)
        with TemporaryDirectory(dir=data_directory) as staging_path:
            staging = Path(staging_path).relative_to(PROJECT)
            bundle = staging / "result"
            bundle.mkdir()
            clip = bundle / "kavsak.mp4"
            polygon = prepare_clip(Path("ornek_mobese.mp4"), clip, cv2, get_ffmpeg_exe)
            print("Video hazır. İnce ayarlı YOLO ile kareler işleniyor.", flush=True)
            frames = count_frames(clip, polygon, YOLO("best-ft.pt"), cv2, np, torch, nms)
            counts = [sum(box[4] for box in frame) for frame in frames]
            averages, levels = decision_series(counts)

            with (bundle / "sayim.csv").open("w", encoding="utf-8", newline="") as csv_file:
                writer = csv.writer(csv_file)
                writer.writerow(["time_s", "count", "smooth", "level", "green_s"])
                writer.writerows(
                    (index / FPS, count, round(average, 2), LEVELS[level], GREEN[level])
                    for index, (count, average, level) in enumerate(zip(counts, averages, levels))
                )

            run = uuid4().hex[:12]
            payload = {
                "video": f"data/{run}/kavsak.mp4", "csv": f"data/{run}/sayim.csv",
                "fps": FPS, "width": WIDTH, "height": HEIGHT, "start": CLIP_START,
                "polygon": polygon, "thresholds": [LOW, HIGH], "hold": HOLD,
                "levels": LEVELS, "green": GREEN, "counts": counts,
                "averages": [round(average, 2) for average in averages], "decisions": levels,
                "boxes": frames,
            }
            script = staging / "analysis.js"
            script.write_text(
                "window.smartJunctionAnalysis = " + json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + ";\n",
                encoding="utf-8",
            )
            bundle.rename(data_directory / run)
            script.replace(data_directory / "analysis.js")
            print(f"Panel verisi hazır: {len(frames)} kare | ortalama {sum(counts) / len(counts):.1f} araç")


if __name__ == "__main__":
    main()
