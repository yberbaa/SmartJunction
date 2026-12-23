import type { DetectionBox, Point } from "./panel-ui";

export type AnalysisStart = {
  type: "start";
  fps: number;
  width: number;
  height: number;
  duration: number | null;
  polygon: Point[];
  thresholds: number[];
};

export type AnalysisFrame = {
  type: "frame";
  index: number;
  time: number;
  count: number;
  average: number;
  level: number;
  label: string;
  green: number;
  boxes: DetectionBox[];
  image: string;
};

export type AnalysisEvent = AnalysisStart | AnalysisFrame | { type: "done"; frames: number } | { type: "error"; message: string };

export function readAnalysisStream(response: Response, receive: (event: AnalysisEvent) => void | Promise<void>): Promise<void>;
