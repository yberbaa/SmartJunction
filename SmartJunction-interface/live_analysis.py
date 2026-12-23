"""Analyze an uploaded recording at three frames per second on the local computer."""

import base64
import math
import os
import subprocess
from collections import deque
from contextlib import closing

from prepare_demo import (
    FPS, GREEN, HEIGHT, HIGH, HOLD, LEVELS, LOW, PROJECT, ROI, SMOOTH, WIDTH,
    DensityDecision, detect_frame, fitted_video_area,
)


SAMPLE_FPS = 3
FULL_FRAME = ((0, 0), (1, 0), (1, 1), (0, 1))
REGIONS = {"full": FULL_FRAME, "demo": ROI}


class VideoError(Exception):
    pass


def container_format(header):
    if header[4:8] in (b"ftyp", b"moov", b"mdat", b"wide", b"free"):
        return "mov"
    if header[:4] == b"RIFF" and header[8:12] == b"AVI ":
        return "avi"
    if header.startswith(b"\x1a\x45\xdf\xa3"):
        return "matroska"
    raise VideoError("Bu video biçimi okunamadı. MP4, MOV, AVI, MKV veya WebM dosyası seçin.")


class VideoAnalyzer:
    def __init__(self):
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
        self.cv2 = cv2
        self.np = np
        self.torch = torch
        self.nms = nms
        self.ffmpeg = get_ffmpeg_exe()
        self.model = YOLO(str(PROJECT / "best-ft.pt"))
        empty_frame = np.zeros((HEIGHT, WIDTH, 3), np.uint8)
        detect_frame(empty_frame, empty_frame[:, :, 0], self.model, torch, nms)

    def video_info(self, path):
        cv2 = self.cv2
        capture = cv2.VideoCapture(str(path))
        try:
            width = capture.get(cv2.CAP_PROP_FRAME_WIDTH)
            height = capture.get(cv2.CAP_PROP_FRAME_HEIGHT)
            if not capture.isOpened() or not all(math.isfinite(v) and v > 0 for v in (width, height)):
                raise VideoError("Video açılamadı. Dosyayı başka bir oynatıcıda kontrol edip yeniden deneyin.")
            source_fps = capture.get(cv2.CAP_PROP_FPS)
            frames = capture.get(cv2.CAP_PROP_FRAME_COUNT)
            duration = frames / source_fps if all(math.isfinite(v) and v > 0 for v in (frames, source_fps)) else None
            return fitted_video_area(int(width), int(height)), duration
        finally:
            capture.release()

    def sampled_frames(self, path, demuxer, area):
        x, y, width, height = area
        filters = f"fps={SAMPLE_FPS}:start_time=0,scale={width}:{height},pad={WIDTH}:{HEIGHT}:{x}:{y}:black"
        command = [
            self.ffmpeg, "-nostdin", "-loglevel", "error", "-protocol_whitelist", "file,pipe",
            "-threads", "2", "-f", demuxer, "-i", str(path), "-map", "0:v:0",
            "-an", "-sn", "-dn", "-vf", filters, "-threads:v", "1",
            "-pix_fmt", "bgr24", "-f", "rawvideo", "pipe:1",
        ]
        frame_bytes = WIDTH * HEIGHT * 3
        with subprocess.Popen(
            command, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        ) as process:
            try:
                while raw := process.stdout.read(frame_bytes):
                    if len(raw) != frame_bytes:
                        raise VideoError("Videonun bir karesi eksik okundu.")
                    yield self.np.frombuffer(raw, self.np.uint8).reshape(HEIGHT, WIDTH, 3)
                if process.wait() != 0:
                    raise VideoError("İşleme sırasında video okunamadı. Dosyayı kontrol edip yeniden deneyin.")
            finally:
                if process.poll() is None:
                    process.kill()

    def analyze(self, path, demuxer, region):
        area, duration = self.video_info(path)
        x, y, width, height = area
        polygon = [(x + int(px * width), y + int(py * height)) for px, py in REGIONS[region]]
        mask = self.np.zeros((HEIGHT, WIDTH), self.np.uint8)
        self.cv2.fillPoly(mask, [self.np.array(polygon, dtype=self.np.int32)], 255)
        decision = DensityDecision(round(HOLD * SAMPLE_FPS / FPS))
        recent_counts = deque(maxlen=round(SMOOTH * SAMPLE_FPS / FPS))
        yield {
            "type": "start", "fps": SAMPLE_FPS, "width": WIDTH, "height": HEIGHT,
            "duration": duration, "polygon": polygon, "thresholds": [LOW, HIGH],
        }
        processed = 0
        with closing(self.sampled_frames(path, demuxer, area)) as frames:
            for index, frame in enumerate(frames):
                boxes = detect_frame(frame, mask, self.model, self.torch, self.nms)
                count = sum(box[4] for box in boxes)
                recent_counts.append(count)
                average = sum(recent_counts) / len(recent_counts)
                level = decision.update(average)
                preview = self.cv2.resize(frame, (960, 540), interpolation=self.cv2.INTER_AREA)
                ok, jpg = self.cv2.imencode(".jpg", preview, [self.cv2.IMWRITE_JPEG_QUALITY, 80])
                if not ok:
                    raise VideoError("Kamera önizlemesi oluşturulamadı.")
                processed += 1
                yield {
                    "type": "frame", "index": index, "time": index / SAMPLE_FPS, "count": count,
                    "average": round(average, 2), "level": level, "label": LEVELS[level],
                    "green": GREEN[level], "boxes": boxes,
                    "image": base64.b64encode(jpg).decode("ascii"),
                }
        if not processed:
            raise VideoError("Videoda analiz edilebilen kare bulunamadı.")
        yield {"type": "done", "frames": processed}
