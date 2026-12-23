"use strict";

async function readAnalysisStream(response, receive) {
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.message || "Video gönderilemedi. Yeniden deneyin.");
  }
  if (!response.body) throw new Error("Analiz akışı alınamadı.");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let pending = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      pending += decoder.decode(value, { stream: !done });
      const lines = pending.split("\n");
      pending = lines.pop();
      for (const line of lines) {
        if (line) await receive(JSON.parse(line));
      }
      if (done) {
        if (pending.trim()) await receive(JSON.parse(pending));
        return;
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

if (typeof module !== "undefined") {
  module.exports = { readAnalysisStream };
}
