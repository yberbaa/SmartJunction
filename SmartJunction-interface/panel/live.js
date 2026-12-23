"use strict";

if (window.location.protocol === "http:" && ["127.0.0.1", "localhost"].includes(window.location.hostname)) {
  initializeLivePanel();
}

function initializeLivePanel() {
  const byId = (id) => document.getElementById(id);
  const fileInput = byId("upload-file");
  const region = byId("upload-region");
  const start = byId("upload-start");
  const stop = byId("upload-stop");
  const phase = byId("upload-phase");
  const progress = byId("upload-progress");
  const progressText = byId("upload-progress-text");
  const message = byId("upload-error");
  const results = byId("live-results");
  const image = byId("live-image");
  const overlay = byId("live-overlay");
  const chart = byId("live-chart");
  const toggle = byId("live-toggle");
  const number = new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const countValue = byId("live-count");
  const rawCount = byId("live-raw-count");
  const level = byId("live-level");
  const levelLabel = level.querySelector("span");
  const green = byId("live-green");
  const time = byId("live-time");
  let active = null;
  let metadata = null;
  let averages = [];
  let lastBoxes = [];
  let expected = 0;
  let completed = false;

  function paintChart() {
    if (!metadata || !averages.length) return;
    const duration = completed ? averages.length / metadata.fps
      : Math.max(metadata.duration || 0, averages.length / metadata.fps);
    drawVehicleChart(chart, {
      averages, duration, thresholds: metadata.thresholds, fps: metadata.fps, frame: averages.length - 1,
    });
  }

  function paintOverlay() {
    if (metadata) drawVehicleOverlay(overlay, metadata.polygon, lastBoxes, toggle.checked);
  }

  function setProgress(frames, done = false) {
    progress.hidden = false;
    if (expected || done) {
      progress.max = done ? frames : Math.max(expected, frames + 1);
      progress.value = frames;
    } else {
      progress.removeAttribute("value");
    }
    const total = expected && expected >= frames && !done ? ` / ${expected}` : "";
    progressText.textContent = `${frames}${total} kare işlendi`;
  }

  async function receive(event, signal) {
    if (signal.aborted) return;
    switch (event.type) {
      case "start":
        metadata = event;
        expected = event.duration ? Math.round(event.duration * event.fps) : 0;
        overlay.width = event.width;
        overlay.height = event.height;
        phase.textContent = "Model ilk kareyi inceliyor…";
        setProgress(0);
        break;
      case "frame":
        image.src = `data:image/jpeg;base64,${event.image}`;
        await image.decode();
        if (signal.aborted) return;
        if (!averages.length) phase.textContent = "Video analiz ediliyor…";
        averages.push(event.average);
        lastBoxes = event.boxes;
        countValue.textContent = number.format(event.average);
        rawCount.textContent = event.count;
        level.dataset.level = event.level;
        levelLabel.textContent = event.label;
        green.textContent = event.green;
        time.textContent = `Video zamanı ${number.format(event.time)} sn`;
        results.hidden = false;
        setProgress(event.index + 1);
        paintOverlay();
        paintChart();
        break;
      case "done":
        completed = true;
        phase.textContent = "Analiz tamamlandı.";
        setProgress(event.frames, true);
        paintChart();
        break;
      case "error":
        throw new Error(event.message);
    }
  }

  byId("upload-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const file = fileInput.files[0];
    if (!file || active) return;
    const controller = new AbortController();
    active = controller;
    metadata = null;
    averages = [];
    lastBoxes = [];
    expected = 0;
    completed = false;
    results.hidden = true;
    message.hidden = true;
    progress.hidden = true;
    progressText.textContent = "";
    phase.textContent = "Video hazırlanıyor…";
    start.disabled = fileInput.disabled = region.disabled = true;
    stop.hidden = false;
    stop.disabled = false;

    try {
      const response = await fetch(`/api/analyze?region=${encodeURIComponent(region.value)}`, {
        method: "POST",
        headers: { "Content-Type": "application/octet-stream" },
        body: file,
        signal: controller.signal,
      });
      await readAnalysisStream(response, (result) => receive(result, controller.signal));
      if (!completed && !controller.signal.aborted) throw new Error("Analiz erken sona erdi. Yeniden deneyin.");
    } catch (error) {
      if (!controller.signal.aborted) {
        message.textContent = error.message;
        message.hidden = false;
        phase.textContent = "Analiz tamamlanamadı.";
      }
    } finally {
      if (controller.signal.aborted) phase.textContent = "Analiz durduruldu.";
      if (!completed) progress.hidden = true;
      start.disabled = fileInput.disabled = region.disabled = false;
      stop.hidden = true;
      active = null;
    }
  });

  stop.addEventListener("click", () => {
    stop.disabled = true;
    active?.abort();
  });
  toggle.addEventListener("change", paintOverlay);
  new ResizeObserver(paintChart).observe(chart);
}
