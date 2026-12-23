export type Point = [x: number, y: number];
export type DetectionBox = [left: number, top: number, right: number, bottom: number, inside: boolean];

export function drawVehicleOverlay(canvas: HTMLCanvasElement, polygon: Point[], boxes: DetectionBox[], visible: boolean): void;
export function drawVehicleChart(canvas: HTMLCanvasElement, data: {
  averages: number[];
  thresholds: number[];
  duration: number;
  fps: number;
  frame: number;
}): void;
