import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { withBrowser } from "../../../../scripts/browser.mjs";
import { buildExamples } from "../../../../scripts/examples.mjs";
import { recordingMode, sampleRate } from "../../../../scripts/record-audio.mjs";
import { serve } from "../../../../scripts/server.mjs";

const shots = ["market", "freight", "lock", "cascade", "spray", "pools", "weather", "umbra"];
const seconds = 3;
async function open(context, url, mode) {
  const page = await context.newPage();
  await page.setViewportSize({ width: 640, height: 360 });
  if (mode === "offline")
    await page.addInitScript(recordingMode, {
      rate: sampleRate,
      samples: shots.length * seconds * sampleRate,
    });
  await page.goto(url + (mode === "off" ? "&audio=off" : ""));
  await page.waitForFunction(() => document.documentElement.dataset.ready === "true");
  const call = async (id, args = {}) => {
    const response = await page.evaluate(
      ([id, args]) => window.crystal.invoke(id, args),
      [id, args],
    );
    if (!response.ok) throw Error(`${id} ${response.error.code}`);
    return response.value;
  };
  return { page, call };
}
async function actual(context, url, mode) {
  const { page, call } = await open(context, url, mode);
  try {
    const state = await call("survey.sound");
    assert.equal(state.state, mode === "off" ? "disabled" : "locked");
    assert.equal(state.bytes, 0);
    const button = page.getByRole("switch", { name: "音效" });
    assert.equal(await button.count(), mode === "off" ? 0 : 1);
    await page.keyboard.press("v");
    if (mode === "off") {
      await call("game.step", { count: 9 });
      assert.deepEqual(await call("survey.sound"), state);
      return;
    }
    await page.waitForFunction(
      async () => (await window.crystal.invoke("audio.status")).value.state === "running",
    );
    await call("survey.input", {
      action: { type: "view", id: "market", progress: 0.5, playing: false },
    });
    await call("game.step", { count: 16 });
    const live = await call("survey.sound");
    assert.equal(live.state, "running");
    assert.ok(live.bytes > 0 && live.bytes < 2000000);
    assert.ok(live.layers.some((s) => s.clip === "arcade"));
    const pose = await call("survey.views", { id: "market", progress: 0.5 });
    assert.deepEqual(live.listener.position, pose.position);
    await page.keyboard.press("v");
    await page.waitForFunction(
      async () => (await window.crystal.invoke("audio.status")).value.state === "suspended",
    );
    assert.equal((await call("survey.sound")).state, "suspended");
    return live;
  } finally {
    await page.close();
  }
}
async function analyze(seconds) {
  const buffer = await window.crystalOfflineMix.startRendering();
  const l = buffer.getChannelData(0),
    r = buffer.getChannelData(1);
  let peak = 0;
  for (let i = 0; i < l.length; i++) peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i]));
  const pcm = [l, r].map((track) =>
    new Uint8Array(track.buffer, track.byteOffset, track.byteLength).toBase64(),
  );
  const windows = [];
  for (let i = 0; i < l.length; i += buffer.sampleRate * seconds) {
    const a = i + buffer.sampleRate / 2,
      b = i + buffer.sampleRate * seconds;
    let energy = 0,
      side = 0;
    for (let j = a; j < b; j++) {
      energy += (l[j] * l[j] + r[j] * r[j]) / 2;
      side += (l[j] - r[j]) ** 2;
    }
    windows.push({ rms: Math.sqrt(energy / (b - a)), side: Math.sqrt(side / (b - a)) });
  }
  return { pcm, peak, windows };
}
async function bounce(context, url, live) {
  const { page, call } = await open(context, url, "offline");
  try {
    const samples = [];
    for (const id of shots) {
      await call("survey.input", { action: { type: "view", id, progress: 0.5, playing: false } });
      if (id === "market") {
        await call("game.step", { count: 16 });
        const initial = await call("survey.sound");
        assert.deepEqual(initial.listener, live.listener);
        assert.deepEqual(initial.layers, live.layers);
      }
      await call("game.step", { count: seconds * 60 - (id === "market" ? 16 : 0) });
      const mix = await call("audio.status");
      assert.equal(mix.stolen + mix.dropped, 0);
      assert.ok(mix.active <= 13);
      assert.ok(!mix.voices.some((v) => v.group === "music" || v.group === "engine"));
      const sound = await call("survey.sound");
      assert.equal(sound.state, "offline");
      assert.ok(sound.bytes > 0 && sound.bytes <= 4194304);
      samples.push(sound);
    }
    const result = await page.evaluate(analyze, seconds);
    assert.ok(result.peak > 0.09 && result.peak < 0.85, String(result.peak));
    for (const [i, w] of result.windows.entries()) {
      assert.ok(w.rms > 0.001 && w.rms < 0.15 && w.side > 0.00005, JSON.stringify([shots[i], w]));
    }
    return { ...result, samples };
  } finally {
    await page.close();
  }
}
function decode(encoded) {
  const b = Buffer.from(encoded, "base64");
  return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4);
}
function deviation(a, b) {
  // A browser can sum source nodes in different orders. Compare every
  // sample within float rounding error and require identical simulation data.
  let worst = 0;
  for (const i of [0, 1]) {
    const left = decode(a[i]),
      right = decode(b[i]);
    assert.equal(left.length, right.length);
    for (let j = 0; j < left.length; j++) worst = Math.max(worst, Math.abs(left[j] - right[j]));
  }
  assert.ok(worst < 1e-6, String(worst));
  return worst;
}
const out = await mkdtemp(join(tmpdir(), "heliograph-spatial-"));
try {
  await buildExamples(out, { names: ["heliograph"] });
  const server = await serve(out, 0);
  try {
    await withBrowser(async (browser) => {
      const url = `${server.url}/heliograph/?paused`;
      await actual(browser, url, "off");
      const live = await actual(browser, url, "live");
      const a = await bounce(browser, url, live);
      const b = await bounce(browser, url, live);
      assert.deepEqual(a.samples, b.samples);
      console.log("PASS", a.peak, deviation(a.pcm, b.pcm), a.samples.at(-1).bytes, a.windows);
    });
  } finally {
    await server.close();
  }
} finally {
  await rm(out, { recursive: true, force: true });
}
