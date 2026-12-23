"use strict";

function drawVehicleOverlay(canvas, polygon, boxes, visible) {
  const context = canvas.getContext("2d");
  context.clearRect(0, 0, canvas.width, canvas.height);
  if (!visible) return;

  context.beginPath();
  polygon.forEach(([x, y], index) => {
    if (index === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  });
  context.closePath();
  context.strokeStyle = "#ffdc56";
  context.lineWidth = 5;
  context.stroke();

  context.lineWidth = 4;
  context.lineJoin = "round";
  for (const [left, top, right, bottom, inside] of boxes) {
    context.strokeStyle = inside ? "#328bff" : "#a6adb3";
    context.strokeRect(left, top, right - left, bottom - top);
  }
}

function drawVehicleChart(canvas, { averages, thresholds, duration, fps, frame }) {
  const { width, height } = canvas.getBoundingClientRect();
  if (width < 60 || height < 40 || !averages.length) return;

  const density = window.devicePixelRatio || 1;
  const pixelsWide = Math.round(width * density);
  const pixelsHigh = Math.round(height * density);
  if (canvas.width !== pixelsWide || canvas.height !== pixelsHigh) {
    canvas.width = pixelsWide;
    canvas.height = pixelsHigh;
  }

  const ctx = canvas.getContext("2d");
  ctx.setTransform(density, 0, 0, density, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const left = 32;
  const right = width - 26;
  const top = 14;
  const bottom = height - 26;
  const maxValue = averages.reduce((max, value) => Math.max(max, value), Math.max(...thresholds));
  const stepY = Math.max(10, Math.ceil(maxValue / 40) * 10);
  const chartMax = Math.ceil(maxValue / stepY) * stepY;
  const horizontal = (seconds) => left + (right - left) * seconds / duration;
  const vertical = (value) => bottom - (bottom - top) * value / chartMax;

  function horizontalLine(y, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(right, y);
    ctx.stroke();
  }

  ctx.font = "12px Segoe UI, sans-serif";
  ctx.textBaseline = "middle";
  ctx.textAlign = "right";
  ctx.fillStyle = "#596b7d";
  for (let value = 0; value <= chartMax; value += stepY) {
    const y = vertical(value);
    horizontalLine(y, "#e5ecf0");
    ctx.fillText(String(value), left - 7, y);
  }

  const step = Math.max(5, Math.ceil(duration / (width < 440 ? 3 : 6) / 5) * 5);
  ctx.textAlign = "center";
  for (let seconds = 0; seconds < duration * 0.9; seconds += step) {
    ctx.fillText(`${seconds} sn`, horizontal(seconds), bottom + 15);
  }
  ctx.fillText(`${Number(duration.toFixed(1)).toLocaleString("tr-TR")} sn`, right, bottom + 15);

  ctx.setLineDash([5, 4]);
  thresholds.forEach((value, index) => horizontalLine(vertical(value), index === 0 ? "#af671d" : "#65788d"));
  ctx.setLineDash([]);

  function trace(last, color, lineWidth) {
    ctx.beginPath();
    ctx.moveTo(horizontal(0), vertical(averages[0]));
    for (let index = 1; index <= last; index += 1) {
      ctx.lineTo(horizontal(index / fps), vertical(averages[index]));
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
  if (frame < averages.length - 1) trace(averages.length - 1, "#9ac9bc", 1.5);
  trace(frame, "#087354", 2.4);

  const x = horizontal(frame / fps);
  const y = vertical(averages[frame]);
  ctx.strokeStyle = "#8398a9";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, top);
  ctx.lineTo(x, bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, 4.6, 0, Math.PI * 2);
  ctx.fillStyle = "#087354";
  ctx.fill();
}

if (typeof module !== "undefined") {
  module.exports = { drawVehicleOverlay, drawVehicleChart };
}
