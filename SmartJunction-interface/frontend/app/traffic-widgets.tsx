import { useEffect, useRef, type ReactNode } from "react";
import {
  drawVehicleChart, drawVehicleOverlay, type DetectionBox, type Point,
} from "../../panel/panel-ui.js";

export const formatCount = new Intl.NumberFormat("tr-TR", {
  minimumFractionDigits: 1, maximumFractionDigits: 1,
});

export function TrafficMetrics({ average, count, level, label, green }: {
  average: number;
  count: number;
  level: number;
  label: string;
  green: number;
}) {
  return (
    <section className="metrics" aria-label="Kare sonuçları">
      <div className="card stat">
        <h2>Bölgedeki araç sayısı</h2>
        <div className="stat-value">{formatCount.format(average)}</div>
        <p>{count} araç bu karede · Son 1 sn ortalaması</p>
      </div>
      <div className="card stat">
        <h2>Yoğunluk</h2>
        <div className="level" data-level={level}><i aria-hidden="true" /><span>{label}</span></div>
        <p>Seviye değişimi için 3 sn kararlılık</p>
      </div>
      <div className="card stat recommendation">
        <h2>Önerilen yeşil süre</h2>
        <div className="stat-value">{green} <small>sn</small></div>
      </div>
    </section>
  );
}

export function CameraCard({ title, width, height, polygon, boxes, visible, onToggle, children, controls, time }: {
  title: string;
  width: number;
  height: number;
  polygon: Point[];
  boxes: DetectionBox[];
  visible: boolean;
  onToggle: (visible: boolean) => void;
  children: ReactNode;
  controls?: ReactNode;
  time?: string;
}) {
  const overlay = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (overlay.current) drawVehicleOverlay(overlay.current, polygon, boxes, visible);
  }, [polygon, boxes, visible]);

  return (
    <section className="card camera" aria-label={title}>
      <div className="camera-heading">
        <h2>{title}</h2>
        <label className="overlay-toggle">
          <input type="checkbox" checked={visible} onChange={(event) => onToggle(event.target.checked)} />
          Kutuları ve bölgeyi göster
        </label>
      </div>
      <div className="video-frame">
        {children}
        <canvas ref={overlay} width={width} height={height} aria-hidden="true" />
      </div>
      {controls}
      <div className="key" aria-label="Görüntü işaretleri">
        <span><i className="key-area" /> Sayım bölgesi</span>
        <span><i className="key-in" /> Sayılan araç</span>
        <span><i className="key-out" /> Bölge dışında</span>
        {time && <span className="video-time" id="live-time">{time}</span>}
      </div>
    </section>
  );
}

export function TrafficChart({ averages, thresholds, duration, fps, frame, children }: {
  averages: number[];
  thresholds: number[];
  duration: number;
  fps: number;
  frame: number;
  children?: ReactNode;
}) {
  const chart = useRef<HTMLCanvasElement>(null);
  const redraw = useRef<() => void>(() => {});
  useEffect(() => {
    const canvas = chart.current;
    if (!canvas) return;
    redraw.current = () => drawVehicleChart(canvas, { averages, thresholds, duration, fps, frame });
    redraw.current();
  }, [averages, thresholds, duration, fps, frame]);
  useEffect(() => {
    const canvas = chart.current;
    if (!canvas) return;
    const observer = new ResizeObserver(() => redraw.current());
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  return (
    <section className="card history" aria-label="Araç sayısının zamanla değişimi">
      <div className="history-heading">
        <h2>Araç sayısının zamanla değişimi</h2>
        <div className="key chart-key">
          <span><i className="key-series" /> Ortalama</span>
          <span><i className="key-threshold-low" /> Düşük eşik · {thresholds[0]}</span>
          <span><i className="key-threshold-high" /> Yüksek eşik · {thresholds[1]}</span>
        </div>
      </div>
      <canvas ref={chart} className="vehicle-chart" role="img" aria-label="İşlenen karelerdeki ortalama araç sayısı grafiği" />
      {children}
    </section>
  );
}
