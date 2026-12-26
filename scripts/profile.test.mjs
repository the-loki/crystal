import assert from "node:assert/strict";
import { test } from "node:test";
import { summarize } from "./profile.mjs";

function frame(sequence, status, ms) {
  return {
    sequence,
    source: "step",
    tick: sequence * 2,
    startTick: sequence * 2 - 2,
    wallMs: sequence + 1,
    cpuEncodeMs: sequence,
    systemWallMs: 1,
    failed: false,
    ram: { used: 64, peak: 128 },
    vram: { used: 32 * sequence, peak: 160 },
    gpu: { status, ms },
  };
}
test("Profiling separates real GPU timestamps from skipped samples and reports memory ranges", () => {
  const rows = [
    frame(1, "ready", 8),
    frame(2, "ready", 4),
    frame(3, "busy", null),
    frame(4, "ready", 5),
  ];
  const result = summarize(rows);
  assert.deepEqual(result.gpuMs, { p50: 5, p95: 8 });
  assert.deepEqual(result.cpuEncodeMs, { p50: 2, p95: 4 });
  assert.deepEqual(result.gpuSamples, { ready: 3, busy: 1 });
  assert.deepEqual(result.vram, { min: 32, max: 128, peak: 160 });
  assert.equal(result.ticks, 8);
  assert.equal(result.frames, 4);
});

test("A missing timestamp feature leaves GPU times unavailable and a damaged trace is rejected", () => {
  const rows = [frame(1, "unsupported", null), frame(2, "unsupported", null)];
  assert.equal(summarize(rows).gpuMs, null);
  assert.throws(() => summarize([]));
  assert.throws(() => summarize([rows[0], rows[0]]));
  assert.throws(() => summarize([{ ...rows[0], failed: true }]));
  assert.throws(() => summarize([rows[0], { ...rows[1], startTick: 0 }]));
});
