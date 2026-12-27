import assert from "node:assert/strict";
import { test } from "node:test";
import { exercise, options, replayStart, summarize, variants, workload } from "./profile.mjs";
import { geometryMetrics, transfers, versusClassic } from "./profile-geometry.mjs";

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
async function delayedProfile(readyAfter, passes = false) {
  let waits = 0;
  const client = {
    requestAnimationFrame(next) {
      waits++;
      next();
    },
    crystal: {
      async invoke(id) {
        if (id === "game.status") return { ok: true, value: { hz: 60 } };
        if (id === "trace.frames") {
          const item = waits > readyAfter ? frame(1, "ready", 4) : frame(1, "pending", null);
          return { ok: true, value: { items: [item], more: false } };
        }
        if (id === "trace.frame")
          return {
            ok: true,
            value: { summary: frame(1, "ready", 4), gpuPasses: [{ name: "Sky", ms: 2 }] },
          };
        return { ok: true, value: {} };
      },
    },
  };
  const { rows } = await exercise({ name: "sample", frames: 1, warmup: 0, passes }, client);
  return { waits: waits - 1, report: summarize(rows) };
}

test("The final allowed animation frame can still complete a pending timestamp", async () => {
  const last = await delayedProfile(60);
  assert.equal(last.waits, 60);
  assert.deepEqual(last.report.gpuSamples, { ready: 1 });
  const late = await delayedProfile(61);
  assert.equal(late.waits, 60);
  assert.deepEqual(late.report.gpuSamples, { pending: 1 });
  assert.equal((await delayedProfile(0)).waits, 0);
});

test("A timestamp that settles during pass inspection agrees with its pass data", async () => {
  const { report } = await delayedProfile(61, true);
  assert.deepEqual(report.gpuMs, { p50: 4, p95: 4 });
  assert.deepEqual(report.passes, [{ name: "Sky", samples: 1, p50: 2, p95: 2 }]);
});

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
  const all = ["heliograph", "momiji", "pinball", "saltline", "tidelight", "veilward"];
  const parse = (...args) => options(args, all);
  assert.deepEqual(parse(), { names: all });
  assert.deepEqual(parse("momiji"), { names: ["momiji"] });
  assert.deepEqual(parse("--profile", "native"), {
    names: ["saltline", "veilward", "heliograph"],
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

test("Flight measurements exclude warp, survey holds and grounded frames", () => {
  const start = {
    phase: "flight",
    leg: 3,
    distance: 42000,
    practice: false,
    flight: { grounded: false, crashed: false },
  };
  const end = { ...start, distance: 42588 };
  const sample = (to) => workload("heliograph", start, { ...end, ...to });
  assert.deepEqual(sample({}), { workload: "flight", leg: [3, 3], distance: [42000, 42588] });
  for (const changed of [
    { phase: "link" },
    { practice: true },
    { distance: 42000 },
    { flight: { grounded: true } },
    { flight: { crashed: true } },
  ])
    assert.throws(() => sample(changed));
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

test("The profiling slot override is bounded and independent of resolution", () => {
  const parse = (slots) => options(["heliograph", "--gpu-slots", slots], ["heliograph"]);
  for (const size of [1, 3, 16, 32])
    assert.deepEqual(parse(String(size)), { names: ["heliograph"], gpuSlots: size });
  for (const size of ["", "0", "1.5", "33", "1e1", " 3", "0x10"])
    assert.throws(() => parse(size), /gpu-slots/);
  assert.equal(options(["heliograph", "--gpu-slots=3", "--profile", "native"]).gpuSlots, 3);
});

test("Geometry comparisons run only replayable games with the selected profile", () => {
  const scenes = ["heliograph", "momiji", "saltline", "veilward"];
  const parse = (...args) => options(args, scenes);
  assert.deepEqual(parse("--geometry", "compare"), {
    names: ["saltline", "veilward", "heliograph"],
    geometry: "compare",
  });
  for (const geometry of ["classic", "default", "full", "compare"]) {
    assert.deepEqual(parse("saltline", "--profile=native", "--geometry", geometry), {
      names: ["saltline"],
      resolution: "native",
      viewport: { width: 2560, height: 1440 },
      geometry,
    });
  }
  assert.throws(() => parse("momiji", "--geometry=compare"), /geometry/);
  assert.throws(() => parse("--geometry=unknown"), /geometry/);
});

test("Geometry accounting separates selected triangles, heap occupancy, IO totals and the sampled window", () => {
  const scene = (n) => ({ camera: { triangles: n } });
  assert.deepEqual(geometryMetrics("classic", scene(8), scene(12)), {
    mode: "classic",
    camera: { triangles: [8, 12] },
  });
  assert.throws(() => geometryMetrics("full", {}, {}));
  const part = (n) => ({
    camera: { triangles: n, pages: 3, meshlets: 5, fallback: 1 },
    shadow: { triangles: 2 * n, pages: 4, meshlets: 6, fallback: 2 },
    resident: n,
    residentBytes: n * 100,
    maxBytes: 4096,
    pages: 24,
    leaves: 12,
    failed: {},
    display: "shaded",
    errorPixels: 2,
    shadowErrorPixels: 2,
    budgetLimited: 0,
    feedback: { completed: 10, errors: 0, skipped: 0 },
  });
  const sample = (n) => ({
    parts: [part(n), part(7)],
    io: {
      downloaded: n * 30,
      loads: n,
      compressedBytes: 50,
      compressedHits: n * 7,
      cachedBytes: 100,
      errors: 0,
    },
  });
  const metrics = geometryMetrics("default", sample(4), sample(5));
  assert.deepEqual(metrics.camera, {
    triangles: [11, 12],
    pages: [6, 6],
    meshlets: [10, 10],
    fallback: [2, 2],
  });
  assert.deepEqual(metrics.shadow.triangles, [22, 24]);
  assert.equal(metrics.heap.maxBytes, 8192);
  assert.deepEqual(metrics.heap.residentBytes, [1100, 1200]);
  assert.deepEqual(metrics.heap.resident, [11, 12]);
  assert.equal(metrics.heap.pages, 48);
  assert.equal(metrics.heap.leaves, 24);
  assert.deepEqual(metrics.io, {
    downloaded: 150,
    loads: 5,
    cachedBytes: 100,
    compressedBytes: 50,
    compressedHits: 35,
    windowDecodes: 8,
    windowBytes: 30,
    windowLoads: 1,
  });
  assert.throws(() => geometryMetrics("default", sample(5), sample(4)));
  assert.throws(() => geometryMetrics("default", sample(4), { ...sample(5), parts: [] }));
  const end = sample(5);
  end.parts[0].failed = { 0: "Network error" };
  assert.throws(() => geometryMetrics("default", sample(4), end), /failed/i);
});

test("Deltas use the same simulation endpoints and unavailable timestamps stay unavailable", () => {
  const sample = (mode, n) => ({
    playback: { start: { meter: 50 }, end: { meter: 65 } },
    row: {
      geometry: { mode, camera: { triangles: [n, n + 5] } },
      gpuMs: { p50: n / 10, p95: n / 9 },
      vram: { max: 1024 * n },
    },
  });
  const original = sample("classic", 50);
  const streamed = sample("default", 41);
  assert.deepEqual(versusClassic(original, streamed), {
    cameraTriangles: [-9, -9],
    vramBytes: -9216,
    gpuMs: { p50: -0.9, p95: -1 },
  });
  streamed.row.gpuMs = null;
  assert.equal(versusClassic(original, streamed).gpuMs, null);
  streamed.playback.end.meter = 64;
  assert.throws(() => versusClassic(original, streamed), /replay/i);
});

test("The comparison emits independent classic, default and full runs grouped by replay", () => {
  const names = ["saltline", "veilward"];
  assert.deepEqual(variants({ names, geometry: "compare" }), [
    { name: "saltline", geometry: "classic" },
    { name: "saltline", geometry: "default" },
    { name: "saltline", geometry: "full" },
    { name: "veilward", geometry: "classic" },
    { name: "veilward", geometry: "default" },
    { name: "veilward", geometry: "full" },
  ]);
  assert.deepEqual(variants({ names: ["saltline"], geometry: "full" }), [
    { name: "saltline", geometry: "full" },
  ]);
  assert.deepEqual(variants({ names: ["tidelight"] }), [{ name: "tidelight" }]);
  assert.equal(variants({ names: ["momiji"] }).length, 4);
});

test("Explicit geometry runs use the cliff road and the bridge combat while ordinary profiles stay at 52%", () => {
  const race = { hz: 60, endTick: 2855 },
    combat = { hz: 60, endTick: 3287 };
  assert.equal(replayStart(race, "saltline"), 1799);
  assert.equal(replayStart(combat, "veilward"), 1052);
  assert.equal(replayStart(race), 1485);
  assert.equal(replayStart(combat), 1709);
  const warrior = {
    phase: "play",
    stage: "bridge",
    hero: { health: 74 },
    opponents: [],
    bursts: 1,
    parries: 2,
    kills: 4,
  };
  const after = { ...warrior, stage: "heart", hero: { health: 100 }, kills: 5 };
  assert.deepEqual(workload("veilward", warrior, after).kills, [4, 5]);
});

test("Only transferred geometry response bodies count toward the model download total", () => {
  const record = (file, encodedBodySize) => ({
    name: `https://example.test/play/assets/${file}`,
    encodedBodySize,
  });
  assert.deepEqual(
    transfers([
      record("cliff-far.glb.gz", 150),
      record("blocks/index.cgb?v=45", 50),
      record("blocks/missing.cgb", 0),
      record("blocks/page.cgb", 400),
      record("cliff-normal.webp", 200),
      record("menu.js", 35),
    ]),
    {
      glb: { requests: 1, bytes: 150 },
      blocks: { requests: 3, bytes: 450 },
      requests: 4,
      bytes: 600,
    },
  );
  assert.throws(() => transfers([record("menu.js", 120)]), /geometry/i);
});

test("Pressure, missed GPU feedback and actual pixel targets are visible alongside selection", () => {
  const side = { triangles: 120, pages: 3, meshlets: 8, fallback: 1 };
  const stats = (v) => ({
    parts: [
      {
        camera: side,
        shadow: side,
        errorPixels: 2.5,
        shadowErrorPixels: 4,
        display: "shaded",
        budgetLimited: v,
        feedback: { completed: 10, skipped: 3 * v, errors: 0 },
        resident: 4,
        residentBytes: 300,
        maxBytes: 512,
        pages: 7,
        leaves: 4,
        failed: {},
      },
    ],
    io: {
      downloaded: 300,
      loads: 2,
      compressedBytes: 0,
      compressedHits: 0,
      cachedBytes: 128,
      errors: 0,
    },
  });
  const report = geometryMetrics("default", stats(1), stats(2));
  assert.deepEqual(report.heap.budgetLimited, [1, 2]);
  assert.equal(report.skippedFeedback, 3);
  assert.equal(report.errorPixels, 2.5);
  assert.equal(report.shadowErrorPixels, 4);
  const wrong = stats(2);
  wrong.parts[0].display = "residency";
  assert.throws(() => geometryMetrics("default", stats(1), wrong), /shaded/);
});

test("An explicit replay start needs one game, sixty warmup frames and space for a full window", () => {
  const args = ["heliograph", "--start-tick", "19760", "--passes"];
  const config = options(args);
  assert.deepEqual(config, { names: ["heliograph"], startTick: 19760, passes: true });
  const tape = { hz: 60, endTick: 21342 };
  assert.equal(replayStart(tape, "heliograph", config.startTick), 19760);
  assert.throws(() => replayStart(tape, "heliograph", tape.endTick - 120));
  for (const tick of ["59", "60.5", "-1", "1e2", "", "9007199254740992"])
    assert.throws(() => options(["heliograph", "--start-tick", tick]));
  for (const games of [[], ["pinball"], ["veilward", "saltline"]])
    assert.throws(() => options([...games, "--start-tick=60"]));
});
test("Pass percentiles add repeated slices by name per frame and skip missing pass timings", () => {
  const a = frame(1, "ready", 2),
    b = frame(2, "busy", null),
    c = frame(3, "ready", 4);
  const pass = (name, ms) => ({ name, ms });
  a.gpuPasses = [pass("Shadow", 0.2), pass("Shadow", 0.3)];
  b.gpuPasses = [];
  c.gpuPasses = [pass("Shadow", 0.7), pass("Forward", 1)];
  assert.deepEqual(summarize([a, b, c]).passes, [
    { name: "Forward", samples: 1, p50: 1, p95: 1 },
    { name: "Shadow", samples: 2, p50: 0.5, p95: 0.7 },
  ]);
});
