import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { withBrowser } from "./browser.mjs";
import { buildExamples, scenes } from "./examples.mjs";
import { geometryMetrics, transfers, versusClassic } from "./profile-geometry.mjs";
import { serve } from "./server.mjs";

const games = ["saltline", "veilward", "heliograph"];
const geometryModes = ["classic", "default", "full"];
const frames = 120,
  warmup = 60;

export function replayStart(tape, geometryScene, startTick) {
  assert.equal(tape?.hz, 60, "Expected a 60 Hz gameplay replay");
  // Sample near the coastal cliff, during the bridge encounter and on the pass up to the ridge.
  const ratio = { saltline: 0.63, veilward: 0.32, heliograph: 0.306 }[geometryScene] ?? 0.52;
  const start = startTick ?? Math.round(tape.endTick * ratio);
  assert.ok(
    Number.isSafeInteger(tape.endTick) &&
      Number.isSafeInteger(start) &&
      start >= warmup &&
      start + frames < tape.endTick,
    "Replay does not cover the sample window",
  );
  return start;
}

export function options(args, available = scenes()) {
  const {
    values: { profile: resolution, geometry, "start-tick": start, "gpu-slots": slots, passes },
    positionals,
  } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      profile: { type: "string" },
      geometry: { type: "string" },
      "start-tick": { type: "string" },
      "gpu-slots": { type: "string" },
      passes: { type: "boolean" },
    },
  });
  const defaults = resolution === undefined && geometry === undefined ? available : games;
  const names = positionals.length ? positionals : defaults;
  if (!names.every((name) => available.includes(name))) throw Error("Unknown example");
  if (
    geometry !== undefined &&
    (![...geometryModes, "compare"].includes(geometry) ||
      !names.every((name) => games.includes(name)))
  )
    throw Error(
      "Expected --geometry classic|default|full|compare with saltline, veilward or heliograph",
    );
  const settings = geometry ? { names, geometry } : { names };
  if (passes) settings.passes = true;
  if (slots !== undefined) {
    if (!/^\d+$/.test(slots) || Number(slots) < 1 || Number(slots) > 32)
      throw Error("Expected --gpu-slots from 1 to 32");
    settings.gpuSlots = Number(slots);
  }
  if (start !== undefined) {
    const tick = Number(start);
    if (
      names.length !== 1 ||
      !games.includes(names[0]) ||
      !/^\d+$/.test(start) ||
      !Number.isSafeInteger(tick) ||
      tick < warmup
    )
      throw Error("Expected --start-tick of at least 60 with one game");
    settings.startTick = tick;
  }
  if (resolution === undefined) return settings;
  if (!["native", "quality"].includes(resolution) || !names.every((name) => games.includes(name)))
    throw Error("Expected --profile native|quality with saltline, veilward or heliograph");
  return { ...settings, resolution, viewport: { width: 2560, height: 1440 } };
}

export function variants({ names, geometry }) {
  if (geometry) {
    const modes = geometry === "compare" ? geometryModes : [geometry];
    return names.flatMap((name) => modes.map((geometry) => ({ name, geometry })));
  }
  const list = names.map((name) => ({ name }));
  if (names.includes("momiji")) {
    list.push(
      { name: "momiji", tower: true },
      { name: "momiji", tower: true, option: "occlusion" },
      { name: "momiji", option: "taa" },
    );
  }
  return list;
}

function times(samples) {
  if (!samples.length) return null;
  const sorted = samples.toSorted((a, b) => a - b);
  const at = (p) => Number(sorted[Math.ceil(sorted.length * p) - 1].toFixed(4));
  return { p50: at(0.5), p95: at(0.95) };
}
function range(rows, key) {
  const values = rows.map((s) => s[key].used);
  return { min: Math.min(...values), max: Math.max(...values), peak: rows.at(-1)[key].peak };
}

function passTimes(rows) {
  const groups = new Map();
  for (const row of rows) {
    if (row.gpu.status !== "ready") continue;
    const sums = new Map();
    for (const { name, ms } of row.gpuPasses) {
      if (Number.isFinite(ms)) sums.set(name, (sums.get(name) ?? 0) + ms);
    }
    for (const [name, ms] of sums) {
      if (!groups.has(name)) groups.set(name, []);
      groups.get(name).push(ms);
    }
  }
  return Array.from(groups, ([name, values]) => ({
    name,
    samples: values.length,
    ...times(values),
  })).sort((a, b) => b.p50 - a.p50 || a.name.localeCompare(b.name));
}

export function summarize(rows) {
  assert.ok(rows.length, "No trace samples");
  const gpuSamples = {};
  const gpu = [];
  for (const [i, row] of rows.entries()) {
    assert.equal(row.failed, false, "A frame failed");
    assert.equal(row.source, "step");
    assert.ok(Number.isSafeInteger(row.frame), "Simulation step did not render");
    assert.ok(row.tick > row.startTick, "Simulation did not advance");
    if (i) {
      assert.equal(row.frame, rows[i - 1].frame + 1, "Discontinuous GPU frames");
      assert.equal(row.sequence, rows[i - 1].sequence + 1, "Missing frame");
      assert.equal(row.startTick, rows[i - 1].tick, "Missing simulation step");
    }
    const { status, ms } = row.gpu;
    gpuSamples[status] = (gpuSamples[status] ?? 0) + 1;
    if (status === "ready" && Number.isFinite(ms)) gpu.push(ms);
  }
  return {
    frames: rows.length,
    startTick: rows[0].startTick,
    endTick: rows.at(-1).tick,
    ticks: rows.at(-1).tick - rows[0].startTick,
    cpuEncodeMs: times(rows.map((s) => s.cpuEncodeMs)),
    systemsMs: times(rows.map((s) => s.systemWallMs)),
    gpuMs: times(gpu),
    gpuSamples,
    ...(rows[0].gpuPasses && { passes: passTimes(rows) }),
    ram: range(rows, "ram"),
    vram: range(rows, "vram"),
  };
}

export function workload(name, start, end) {
  if (name === "heliograph") {
    for (const state of [start, end])
      assert.ok(
        state.phase === "flight" &&
          !state.practice &&
          !state.flight.grounded &&
          !state.flight.crashed,
        "Expected a live survey flight",
      );
    const distance = [start.distance, end.distance];
    assert.ok(distance[1] > distance[0], "The aircraft did not advance");
    return { workload: "flight", leg: [start.leg, end.leg], distance };
  }
  if (name === "saltline") {
    assert.ok(start.phase === "race" && end.phase === "race", "Expected active racing");
    const distance = [start.player.distance, end.player.distance];
    assert.ok(distance[1] > distance[0], "The car did not advance");
    return { workload: "race", distance };
  }
  assert.ok(start.phase === "play" && end.phase === "play", "Expected live combat");
  const hit = start.opponents.some(({ id, health }) =>
    end.opponents.some((other) => other.id === id && other.health < health),
  );
  assert.ok(
    hit ||
      start.hero.health > end.hero.health ||
      ["bursts", "parries", "kills"].some((key) => end[key] > start[key]),
    "No combat activity in the sampled window",
  );
  return {
    workload: "combat",
    stage: [start.stage, end.stage],
    bursts: [start.bursts, end.bursts],
    parries: [start.parries, end.parries],
    kills: [start.kills, end.kills],
  };
}

// Only the public operation connection is accessible to the workload.
export async function exercise(
  { name, tower, frames, warmup, tape, startTick, geometry, passes, gpuSlots },
  client = window,
) {
  const invoke = async (id, args = {}) => {
    const result = await client.crystal.invoke(id, args);
    if (!result.ok) throw Error(`${id} ${result.error.code}`);
    return result.value;
  };
  async function readTrace() {
    let rows = [];
    for (let wait = 0; wait <= 60; wait++) {
      if (wait) await next();
      rows = [];
      let after = 0,
        more = true;
      while (more) {
        const page = await invoke("trace.frames", { after, limit: 32 });
        rows.push(...page.items);
        more = page.more;
        after = rows.at(-1).sequence;
      }
      if (!rows.some((s) => s.gpu.status === "pending")) break;
    }
    return rows;
  }
  const { hz } = await invoke("game.status");
  const count = hz / 60;
  const next = () => new Promise((resolve) => client.requestAnimationFrame(resolve));
  const game = { saltline: "race", veilward: "ward", heliograph: "survey" }[name];
  async function snapshot(scene) {
    if (geometry === "default") {
      await invoke("stage.geometry.settle");
      return invoke("stage.geometry.stats");
    }
    if (geometry) return (scene ?? (await invoke(`${game}.stats`))).geometry;
  }
  if (tape) {
    const state = await invoke("replay.play", { tape, mode: "load" });
    if (!state.paused || state.tick !== 0 || !state.replay.active || count !== 1)
      throw Error("Expected a fresh paused replay");
    // Seek before tracing. Only warming and measured steps render every tick.
    for (let skip = startTick - warmup; skip > 0; skip -= 600)
      await invoke("game.step", { count: Math.min(skip, 600) });
  }
  if (tower) {
    await invoke("garden.focus", { site: 0 });
    await invoke("game.step", { count: 120 });
  }
  const timing = await invoke("trace.configure", {
    enabled: true,
    gpu: true,
    capacity: frames,
    gpuSlots,
  });
  let start, initial;
  for (let i = 0; i < warmup + frames; i++) {
    // Give the new view time to request deeper cuts, then leave the remaining warmup uninterrupted.
    if (geometry === "default" && i < warmup / 2 && i % 4 === 0)
      await invoke("stage.geometry.settle");
    if (tape && i === warmup) {
      start = await invoke(`${game}.state`);
      initial = await snapshot();
    }
    await next();
    if (name === "pinball" && (i === warmup - 16 || i === warmup))
      await invoke("pinball.input", { key: "launch", down: i < warmup });
    if (name === "tidelight" && i === warmup) await invoke("tide.aim", { x: 355, y: 140 });
    await invoke("game.step", { count });
  }
  const rows = await readTrace();
  const { lastError, paused, replay } = await invoke("game.status");
  const prefix = tape ? game : name === "momiji" ? "garden" : "";
  const scene = prefix ? await invoke(`${prefix}.stats`) : {};
  const { visible, occluded, triangles } = scene;
  const final = await snapshot(scene);
  let playback;
  if (tape) {
    if (!paused || !replay.active) throw Error("Playback ended during the measurement");
    const { selection } = await invoke("stage.graph.stats");
    const { renderWidth, renderHeight } = await invoke("stage.tsr.stats");
    playback = {
      start,
      end: await invoke(`${game}.state`),
      resolution: selection.resolution,
      renderWidth,
      renderHeight,
    };
  }
  const gpu = await invoke("gpu.inspect");
  const memory = await invoke("resources.status");
  if (passes) {
    for (const row of rows) {
      const frame = await invoke("trace.frame", { sequence: row.sequence });
      row.gpu = frame.summary.gpu;
      row.gpuPasses = frame.gpuPasses;
    }
  }
  await invoke("trace.configure", { enabled: false });
  return {
    rows,
    playback,
    gpu,
    gpuSlots: timing.gpuSlots,
    memory,
    lastError,
    visible,
    occluded,
    triangles,
    initial,
    final,
  };
}

async function recording(name, geometry, startTick) {
  if (!games.includes(name)) return {};
  const file = new URL(`../examples/replays/${name}.json`, import.meta.url);
  const tape = JSON.parse(await readFile(file, "utf8"));
  return { tape, startTick: replayStart(tape, geometry ? name : undefined, startTick) };
}

async function profile(
  context,
  origin,
  { name, tower = false, option = "", geometry },
  { viewport, resolution, passes, gpuSlots = 16 },
  source,
) {
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    if (viewport) await page.setViewportSize(viewport);
    if (geometry) await page.addInitScript(() => performance.setResourceTimingBufferSize(4096));
    const url = new URL(`/${name}/?paused&gpuTiming`, origin);
    if (option) url.searchParams.set(option, "1");
    if (resolution) url.searchParams.set("resolution", resolution);
    if (geometry && geometry !== "default") url.searchParams.set("geometry", geometry);
    await page.goto(url.href, { waitUntil: "networkidle" });
    await page.waitForFunction(() => document.documentElement.dataset.ready === "true");
    const params = { name, tower, frames, warmup, geometry, passes, gpuSlots, ...source };
    const { rows, gpu, memory, lastError, playback, initial, final, ...scene } =
      await page.evaluate(exercise, params);
    const { width, height, adapter, architecture, issues, lost } = gpu;
    assert.deepEqual([...errors, ...issues], []);
    assert.equal(lost, false);
    assert.equal(lastError, "");
    assert.equal(memory.denied, 0);
    assert.equal(memory.errors, 0);
    assert.equal(rows.length, frames);
    const summary = summarize(rows);
    if (viewport) assert.deepEqual([width, height], [viewport.width, viewport.height]);
    if (params.tape) {
      assert.equal(summary.startTick, params.startTick);
      assert.equal(summary.ticks, frames);
      assert.equal(playback.resolution, resolution ?? "native");
      const { start, end, ...render } = playback;
      assert.ok(scene.visible > 0, "Empty gameplay scene");
      const scale = playback.resolution === "native" ? 1 : 2 / 3;
      assert.equal(render.renderWidth, Math.round(width * scale));
      assert.equal(render.renderHeight, Math.round(height * scale));
      Object.assign(scene, render, workload(name, start, end));
    }
    if (geometry) {
      scene.geometry = geometryMetrics(geometry, initial, final);
      scene.geometry.transfer = transfers(
        await page.evaluate(() =>
          performance
            .getEntriesByType("resource")
            .map(({ name, encodedBodySize }) => ({ name, encodedBodySize })),
        ),
      );
    }
    const budget = { ram: memory.ram.limit, vram: memory.vram.limit };
    const row = {
      name,
      tower,
      option,
      width,
      height,
      adapter,
      architecture,
      ...scene,
      ...summary,
      budget,
    };
    return { row, playback };
  } finally {
    await page.close();
  }
}

async function profiles(settings) {
  const { names } = settings;
  const directory = await mkdtemp(join(tmpdir(), "crystal-profile-"));
  try {
    await buildExamples(directory, { names });
    const server = await serve(directory, 0);
    try {
      return await withBrowser(async (context) => {
        const results = [];
        const sources = new Map();
        for (const name of names)
          sources.set(name, await recording(name, settings.geometry, settings.startTick));
        let baseline;
        for (const spec of variants(settings)) {
          const sample = await profile(context, server.url, spec, settings, sources.get(spec.name));
          if (settings.geometry === "compare") {
            if (spec.geometry === "classic") baseline = sample;
            else sample.row.vsClassic = versusClassic(baseline, sample);
          }
          results.push(sample.row);
        }
        return results;
      });
    } finally {
      await server.close();
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  console.log(JSON.stringify(await profiles(options(process.argv.slice(2))), null, 2));
}
