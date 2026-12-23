"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { readAnalysisStream, type AnalysisFrame, type AnalysisStart } from "../../panel/analysis-stream.js";
import { CameraCard, TrafficChart, TrafficMetrics, formatCount } from "./traffic-widgets";

// Stream uploads directly to Python in development to avoid Next's proxy buffering.
const analysisUrl = process.env.NODE_ENV === "development"
  ? "http://127.0.0.1:8765/api/analyze"
  : "/api/analyze";

export function LiveAnalysis() {
  const abort = useRef<AbortController | null>(null);
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [meta, setMeta] = useState<AnalysisStart | null>(null);
  const [latest, setLatest] = useState<AnalysisFrame | null>(null);
  const [averages, setAverages] = useState<number[]>([]);
  const [completed, setCompleted] = useState(0);
  const [visible, setVisible] = useState(true);

  useEffect(() => () => abort.current?.abort(), []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (abort.current) return;
    const form = new FormData(event.currentTarget);
    const file = form.get("video");
    if (!(file instanceof File) || !file.size) return;

    const controller = new AbortController();
    abort.current = controller;
    const { signal } = controller;
    let receivedDone = false;
    setRunning(true);
    setStatus("Video hazırlanıyor…");
    setError("");
    setMeta(null);
    setLatest(null);
    setAverages([]);
    setCompleted(0);

    try {
      const region = encodeURIComponent(String(form.get("region")));
      const response = await fetch(`${analysisUrl}?region=${region}`, {
        method: "POST",
        headers: { "Content-Type": "application/octet-stream" },
        body: file,
        signal,
      });
      await readAnalysisStream(response, async (item) => {
        if (signal.aborted) return;
        switch (item.type) {
          case "start":
            setMeta(item);
            setStatus("Model ilk kareyi inceliyor…");
            break;
          case "frame": {
            const preview = new Image();
            preview.src = `data:image/jpeg;base64,${item.image}`;
            await preview.decode();
            if (signal.aborted) return;
            if (item.index === 0) setStatus("Video analiz ediliyor…");
            setLatest(item);
            setAverages((values) => [...values, item.average]);
            break;
          }
          case "done":
            receivedDone = true;
            setCompleted(item.frames);
            setStatus("Analiz tamamlandı.");
            break;
          case "error":
            throw new Error(item.message);
        }
      });
      if (!receivedDone && !signal.aborted) throw new Error("Analiz erken sona erdi. Yeniden deneyin.");
    } catch (issue) {
      if (!signal.aborted) {
        setError(issue instanceof Error ? issue.message : "Bir hata oluştu. Yeniden deneyin.");
        setStatus("Analiz tamamlanamadı.");
      }
    } finally {
      if (signal.aborted) setStatus("Analiz durduruldu.");
      abort.current = null;
      setRunning(false);
    }
  }

  const frames = averages.length;
  const expected = meta?.duration ? Math.round(meta.duration * meta.fps) : 0;
  const progressMax = completed || (expected ? Math.max(expected, frames + 1) : undefined);

  return (
    <section aria-label="Video analizi">
      <form className="card upload-form" onSubmit={submit}>
        <label className="upload-field">
          <span>Kavşak videosu</span>
          <input name="video" type="file" accept="video/*,.mp4,.mov,.avi,.mkv,.webm" required disabled={running} />
        </label>
        <label className="upload-field">
          <span>Sayım bölgesi</span>
          <select name="region" disabled={running}>
            <option value="full">Tüm görüntü</option>
            <option value="demo">Sağ alt köşe hariç</option>
          </select>
        </label>
        <div className="upload-actions">
          <button className="action-primary" type="submit" disabled={running}>Analiz et</button>
          {running && <button className="action-secondary" type="button" onClick={() => abort.current?.abort()}>Durdur</button>}
        </div>
        {status && <div className="upload-status">
          <span role="status">{status}</span>
          {meta && (running || completed > 0) && (
            <progress aria-label="Video analizinin ilerlemesi" max={progressMax} value={progressMax ? frames : undefined} />
          )}
          {meta && <span className="video-time">
            {frames}{running && expected >= frames && expected ? ` / ${expected}` : ""} kare işlendi
          </span>}
        </div>}
      </form>
      {error && <p id="upload-error" className="error" role="alert">{error}</p>}
      {latest && meta && <div id="live-results">
        <div className="main-grid">
          <CameraCard title="İşlenen video karesi" width={meta.width} height={meta.height}
            polygon={meta.polygon} boxes={latest.boxes} visible={visible} onToggle={setVisible}
            time={`Video zamanı ${formatCount.format(latest.time)} sn`}>
            <img src={`data:image/jpeg;base64,${latest.image}`} alt="Videonun son analiz edilen karesi" />
          </CameraCard>
          <TrafficMetrics {...latest} />
        </div>
        <TrafficChart averages={averages} thresholds={meta.thresholds} fps={meta.fps} frame={frames - 1}
          duration={completed ? frames / meta.fps : Math.max(meta.duration ?? 0, frames / meta.fps)} />
      </div>}
    </section>
  );
}
