import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { withBrowser } from "./browser.mjs";
import { buildExamples, scenes } from "./examples.mjs";
import { serve } from "./server.mjs";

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

export function summarize(rows) {
  assert.ok(rows.length, "No trace samples");
  const gpuSamples = {};
  const gpu = [];
  for (const [i, row] of rows.entries()) {
    assert.equal(row.failed, false, "A frame failed");
    assert.equal(row.source, "step");
    if (i) {
      assert.equal(row.sequence, rows[i - 1].sequence + 1, "Missing frame");
      assert.equal(row.startTick, rows[i - 1].tick, "Missing simulation step");
    }
    const { status, ms } = row.gpu;
    gpuSamples[status] = (gpuSamples[status] ?? 0) + 1;
    if (status === "ready" && Number.isFinite(ms)) gpu.push(ms);
  }
  return {
    frames: rows.length,
    ticks: rows.at(-1).tick - rows[0].startTick,
    cpuEncodeMs: times(rows.map((s) => s.cpuEncodeMs)),
    systemsMs: times(rows.map((s) => s.systemWallMs)),
    gpuMs: times(gpu),
    gpuSamples,
    ram: range(rows, "ram"),
    vram: range(rows, "vram"),
  };
}

// Only the public operation connection is accessible to the workload.
async function exercise({ name, tower, frames, warmup }) {
  const invoke = async (id, args = {}) => {
    const result = await window.crystal.invoke(id, args);
    if (!result.ok) throw Error(`${id} ${result.error.code}`);
    return result.value;
  };
  const { hz } = await invoke("game.status");
  const count = hz / 60;
  const next = () => new Promise((resolve) => requestAnimationFrame(resolve));
  if (tower) {
    await invoke("garden.focus", { site: 0 });
    await invoke("game.step", { count: 120 });
  }
  await invoke("trace.configure", { enabled: true, gpu: true, capacity: frames });
  for (let i = 0; i < warmup + frames; i++) {
    await next();
    if (name === "pinball" && (i === warmup - 16 || i === warmup))
      await invoke("pinball.input", { key: "launch", down: i < warmup });
    if (name === "tidelight" && i === warmup) await invoke("tide.aim", { x: 355, y: 140 });
    await invoke("game.step", { count });
  }
  let rows = [];
  for (let attempt = 0; attempt < 60; attempt++) {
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
    await next();
  }
  const { width, height, adapter, architecture, lost, issues } = await invoke("gpu.inspect");
  const memory = await invoke("resources.status");
  const { lastError } = await invoke("game.status");
  const scene = name === "momiji" ? await invoke("garden.stats") : {};
  await invoke("trace.configure", { enabled: false });
  return {
    rows,
    width,
    height,
    adapter,
    architecture,
    lost,
    issues,
    memory,
    lastError,
    visible: scene.visible,
    occluded: scene.occluded,
    triangles: scene.triangles,
  };
}

async function profile(context, origin, { name, tower = false, option = "" }) {
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const frames = 120,
    warmup = 60;
  try {
    const url = new URL(`/${name}/?paused&gpuTiming`, origin);
    if (option) url.searchParams.set(option, "1");
    await page.goto(url.href, { waitUntil: "networkidle" });
    await page.waitForFunction(() => document.documentElement.dataset.ready === "true");
    const { rows, lost, issues, memory, lastError, ...env } = await page.evaluate(exercise, {
      name,
      tower,
      frames,
      warmup,
    });
    assert.deepEqual([...errors, ...issues], []);
    assert.equal(lost, false);
    assert.equal(lastError, "");
    assert.equal(memory.denied, 0);
    assert.equal(memory.errors, 0);
    assert.equal(rows.length, frames);
    return { name, tower, option, ...env, ...summarize(rows) };
  } finally {
    await page.close();
  }
}

async function profiles(names) {
  const directory = await mkdtemp(join(tmpdir(), "crystal-profile-"));
  try {
    await buildExamples(directory, { names });
    const server = await serve(directory, 0);
    try {
      return await withBrowser(async (context) => {
        const list = names.map((name) => ({ name }));
        if (names.includes("momiji")) {
          list.push(
            { name: "momiji", tower: true },
            { name: "momiji", tower: true, option: "occlusion" },
            { name: "momiji", option: "taa" },
          );
        }
        const results = [];
        for (const spec of list) results.push(await profile(context, server.url, spec));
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
  const names = process.argv.slice(2);
  console.log(JSON.stringify(await profiles(names.length ? names : scenes()), null, 2));
}
