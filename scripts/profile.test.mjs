import assert from "node:assert/strict";
import { test } from "node:test";
import { options, replayStart, summarize, workload } from "./profile.mjs";

function frame(sequence, status, ms) {
  return {
    sequence,
    frame: sequence + 60,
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

test("The default examples keep their viewport and both gameplay profiles target 1440p", () => {
  const all = ["momiji", "pinball", "saltline", "tidelight", "veilward"];
  const parse = (...args) => options(args, all);
  assert.deepEqual(parse(), { names: all });
  assert.deepEqual(parse("momiji"), { names: ["momiji"] });
  assert.deepEqual(parse("--profile", "native"), {
    names: ["saltline", "veilward"],
    resolution: "native",
    viewport: { width: 2560, height: 1440 },
  });
  assert.deepEqual(parse("veilward", "--profile=quality"), {
    names: ["veilward"],
    resolution: "quality",
    viewport: { width: 2560, height: 1440 },
  });
  assert.throws(() => parse("pinball", "--profile", "quality"));
  assert.throws(() => parse("--profile", "fast"));
  assert.throws(() => parse("--profile", "native", "../saltline"));
});

test("Sampled simulation steps must each present a real frame", () => {
  const first = frame(1, "ready", 4);
  assert.throws(() => summarize([{ ...first, frame: null }]));
  assert.throws(() => summarize([first, { ...frame(2, "ready", 5), frame: first.frame + 2 }]));
  assert.throws(() => summarize([{ ...first, tick: first.startTick }]));
});

test("Race samples need forward progress in the race and combat samples need combat activity", () => {
  const race = (distance, phase = "race") => ({ phase, player: { distance } });
  assert.deepEqual(workload("saltline", race(901), race(1005)), {
    workload: "race",
    distance: [901, 1005],
  });
  assert.throws(() => workload("saltline", race(0, "showcase"), race(10)));
  assert.throws(() => workload("saltline", race(980), race(980)));
  assert.throws(() => workload("saltline", race(1800), race(1900, "finish")));
  const fight = {
    phase: "play",
    stage: "warden",
    hero: { action: "", health: 100 },
    bursts: 2,
    parries: 1,
    kills: 5,
    opponents: [{ id: 2, health: 0.5 }],
  };
  assert.equal(workload("veilward", fight, { ...fight, bursts: 3 }).workload, "combat");
  assert.equal(
    workload("veilward", fight, { ...fight, opponents: [{ id: 2, health: 0.4 }] }).workload,
    "combat",
  );
  assert.throws(() => workload("veilward", fight, fight));
  const jump = { ...fight, hero: { health: 100, action: "jump" } };
  assert.throws(() => workload("veilward", jump, fight));
  assert.throws(() => workload("veilward", fight, { ...fight, opponents: [{ health: 1, id: 9 }] }));
  assert.throws(() => workload("veilward", { ...fight, phase: "title" }, { ...fight, bursts: 3 }));
  assert.throws(() => workload("veilward", fight, { ...fight, phase: "victory", kills: 6 }));
});

test("The replay window follows tape length and excludes startup and settlement", () => {
  assert.equal(replayStart({ hz: 60, endTick: 2855 }), 1485);
  assert.equal(replayStart({ hz: 60, endTick: 3287 }), 1709);
  assert.throws(() => replayStart(null));
  assert.throws(() => replayStart({ hz: 60, endTick: 240 }));
  assert.throws(() => replayStart({ hz: 120, endTick: 2855 }));
});
