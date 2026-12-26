import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { withBrowser } from "../../../../scripts/browser.mjs";
import { buildExamples } from "../../../../scripts/examples.mjs";
import { recordingMode, sampleRate } from "../../../../scripts/record-audio.mjs";
import { serve } from "../../../../scripts/server.mjs";

async function replay(tape) {
  const call = async (id, args = {}) => {
    const result = await window.crystal.invoke(id, args);
    if (!result.ok) throw Error(`${id} ${result.error.code}`);
    return result.value;
  };
  await call("replay.play", { tape, mode: "load" });
  let max = 0,
    wide = false,
    storm = false;
  for (let i = 0; i < tape.endTick; i += 360) {
    await call("game.step", { count: Math.min(360, tape.endTick - i) });
    const mix = await call("audio.status");
    if (mix.stolen || mix.dropped) throw Error(`Voice pressure at ${i}`);
    if (mix.voices.some((v) => v.clip === "tower")) wide = true;
    if (mix.voices.some((v) => v.clip === "thunder")) storm = true;
    max = Math.max(max, mix.active);
  }
  const end = await call("survey.state");
  const buf = await window.crystalOfflineMix.startRendering();
  const left = buf.getChannelData(0),
    right = buf.getChannelData(1);
  let peak = 0,
    side = 0,
    energy = 0,
    count = 0;
  const windows = [];
  for (let i = 0; i < left.length; i++) {
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
    side += (left[i] - right[i]) ** 2;
    energy += (left[i] ** 2 + right[i] ** 2) * 0.5;
    if (++count === buf.sampleRate) {
      windows.push(Math.sqrt(energy / count));
      energy = 0;
      count = 0;
    }
  }
  return {
    samples: left.length,
    phase: end.phase,
    peak,
    side: Math.sqrt(side / left.length),
    max,
    wide,
    storm,
    windows,
  };
}
async function inspect(context, url) {
  const tape = JSON.parse(await readFile("examples/replays/heliograph.json", "utf8"));
  const samples = (sampleRate * tape.endTick) / tape.hz;
  const page = await context.newPage();
  try {
    await page.setViewportSize({ width: 640, height: 360 });
    await page.addInitScript(recordingMode, { samples, rate: sampleRate });
    await page.goto(`${url}/heliograph/?paused`);
    await page.waitForFunction(() => document.documentElement.dataset.ready === "true");
    const { windows, ...mix } = await page.evaluate(replay, tape);
    const mean = (a) => a.reduce((n, v) => n + v, 0) / a.length;
    const crossing = mean(windows.slice(174, 195));
    const eclipse = mean(windows.slice(-14, -10));
    console.log({
      ...mix,
      crossing,
      eclipse,
      min: Math.min(...windows),
      maxRms: Math.max(...windows),
    });
    assert.equal(mix.samples, samples);
    assert.equal(mix.phase, "report");
    assert.ok(mix.peak > 0.21 && mix.peak < 0.94);
    assert.ok(mix.side > 0.005 && mix.wide);
    assert.ok(mix.storm, "Missing storm audio during the ridge crossing");
    assert.ok(mix.max <= 24);
    assert.ok(eclipse < crossing * 0.39 && Math.min(...windows) > 0.0002);
  } finally {
    await page.close();
  }
}

const dir = await mkdtemp(join(tmpdir(), "crystal-flight-audio-"));
try {
  await buildExamples(dir, { names: ["heliograph"] });
  const server = await serve(dir, 0);
  try {
    await withBrowser((browser) => inspect(browser, server.url));
  } finally {
    await server.close();
  }
} finally {
  await rm(dir, { recursive: true, force: true });
}
