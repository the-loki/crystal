import assert from "node:assert/strict";
import { test } from "node:test";
import { build } from "esbuild";
import { withBrowser } from "../../../../scripts/browser.mjs";
import { recordingMode } from "../../../../scripts/record-audio.mjs";

async function open(context, seconds = 0) {
  const source = await build({
    stdin: {
      contents: `
export {createEngine,component} from "@crystal/engine";
export {createWardAudio,chime} from "./audio/index.ts";
`,
      resolveDir: "examples/veilward",
    },
    bundle: true,
    format: "esm",
    conditions: ["crystal"],
    write: false,
  });
  const page = await context.newPage();
  if (seconds) await page.addInitScript(recordingMode, { samples: seconds * 48000, rate: 48000 });
  await page.route("**/*", (route) =>
    route.request().url().endsWith("/mix.js")
      ? route.fulfill({ contentType: "text/javascript", body: source.outputFiles[0].text })
      : route.fulfill({
          contentType: "text/html",
          body: "<!doctype html><canvas tabindex='0'></canvas>",
        }),
  );
  await page.goto("http://127.0.0.1/");
  await page.evaluate(async () => {
    const { createEngine, component, chime, createWardAudio } = await import("/mix.js");
    const engine = await createEngine(document.querySelector("canvas"));
    const game = component("scene");
    engine.world.set(engine.world.create(), game, {
      phase: "title",
      stage: "approach",
      speed: 0,
      bossPhase: 0,
      health: 1,
      time: 0,
    });
    const cues = new Map(
      [
        [4, "start"],
        [7, "jump"],
        [7.6, "land"],
        [9, "thunder"],
        [12, "slash1"],
        [12.22, "hit"],
        [12.46, "slash2"],
        [12.72, "hit"],
        [12.98, "slash3"],
        [13.3, "kill"],
        [14.7, "parry"],
        [16, "strike"],
        [16.14, "guard"],
        [16.72, "roll"],
        [17.7, "launch"],
        [18, "hurt"],
        [19.31, "heal"],
        [24, "checkpoint"],
        [31, "thunder"],
        [45, "charge"],
        [46, "burst"],
        [48, "slam"],
        [49, "sweep"],
        [51, "storm"],
        [51.2, "lightning"],
        [51.5, "lightning"],
        [52.1, "lightning"],
        [54, "down"],
        [61, "start"],
        [63, "checkpoint"],
        [76, "awaken"],
        [100, "victory"],
      ].map(([time, name]) => [Math.round(time * 60), name]),
    );
    function simulate({ world, events, tick, dt }) {
      const state = world.singleton(game);
      const t = (tick - 1) * dt;
      const play = t >= 4 && t < 100 && !(t >= 54 && t < 61);
      state.time = t;
      state.phase = t < 4 ? "title" : t >= 100 ? "victory" : play ? "play" : "down";
      state.bossPhase = play ? (t >= 76 ? 2 : t >= 45 ? 1 : 0) : 0;
      state.stage =
        t < 11 ? "approach" : t < 24 ? "court" : t < 39 ? "bridge" : t < 45 ? "heart" : "warden";
      state.speed = play ? 6 : 0;
      state.health = t >= 50 && t < 61 ? 0.18 : 0.85;
      if (play && tick % 17 === 0)
        events.emit(chime, { kind: "step", power: 0.74, pan: tick % 34 ? 0.16 : -0.16 });
      if (play && t > 64 && t < 99) {
        const knife = { 0: "slash1", 13: "hit", 24: "slash2", 36: "hit", 51: "slash3", 74: "roll" };
        const boss = {
          0: "strike",
          45: "sweep",
          72: "parry",
          153: "charge",
          191: "storm",
          205: "lightning",
          219: "lightning",
          271: "slam",
        };
        const hit = knife[tick % 106],
          kind = boss[tick % 312];
        if (hit) events.emit(chime, { kind: hit });
        if (kind) events.emit(chime, { kind, pan: Math.sin(t) * 0.8 });
      }
      if (cues.has(tick - 1))
        events.emit(chime, { kind: cues.get(tick - 1), pan: Math.sin(t) * 0.55 });
    }
    engine.use({ name: "simulation", systems: [{ phase: "update", run: simulate }] });
    const audio = createWardAudio(engine, (w) => w.singleton(game));
    engine.use(audio);
    const agent = engine.connect(["read", "write"]);
    const inspect = async () => {
      const result = await agent.invoke("audio.status", { limit: 64 });
      if (!result.ok) throw Error(result.error.code);
      return result.value;
    };
    Object.assign(window, { engine, audio, inspect });
  });
  return page;
}

test("a 105 second encounter renders to a stereo recording without losing voices", async () => {
  await withBrowser(async (context) => {
    const seconds = 105;
    const page = await open(context, seconds);
    const report = await page.evaluate(async (seconds) => {
      const { engine, audio, inspect, crystalOfflineMix } = window;
      audio.paused(true);
      await engine.step(seconds * 60);
      const status = await inspect();
      const data = await crystalOfflineMix.startRendering();
      const left = data.getChannelData(0),
        right = data.getChannelData(1);
      let peak = 0,
        stereo = 0;
      const levels = [];
      for (let i = 0; i < left.length; i++) {
        peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
        stereo += Math.abs(left[i] - right[i]);
        const k = Math.floor(i / 48000);
        levels[k] = (levels[k] ?? 0) + (left[i] ** 2 + right[i] ** 2) / 96000;
      }
      const ram = engine.resources.usage().ram.used;
      await engine.unuse("veilward.audio");
      const released = ram - engine.resources.usage().ram.used;
      await engine.dispose();
      return {
        peak,
        stereo: stereo / left.length,
        levels: levels.map(Math.sqrt),
        status,
        released,
      };
    }, seconds);
    assert.equal(report.status.state, "offline");
    assert.equal(report.released, report.status.bytes);
    assert.equal(report.status.clips.length, 34);
    assert.equal(report.status.stolen + report.status.dropped, 0);
    assert.ok(report.peak > 0.28 && report.peak < 0.95, String(report.peak));
    assert.ok(report.stereo > 0.014);
    assert.ok(
      report.levels.every((r) => r > 0.009 && r < 0.2),
      String(report.levels),
    );
    assert.ok(report.levels[85] > report.levels[2]);
  });
});

test("V unlocks the live scene and pause ducks action layers without muting rain", async () => {
  await withBrowser(async (context) => {
    const page = await open(context);
    await page.evaluate(() => window.audio.visible(false));
    await page.keyboard.press("v");
    await page.waitForFunction(
      async () => (await window.inspect()).state === "running",
      undefined,
      { timeout: 2500 },
    );
    const levels = await page.evaluate(async () => {
      const { engine, audio, inspect } = window;
      await engine.step(6);
      const read = async () =>
        Object.fromEntries((await inspect()).voices.map((v) => [v.clip, v.volume]));
      const start = await read();
      audio.paused(true);
      const paused = await read();
      audio.paused(false);
      const resumed = await read();
      return { start, paused, resumed };
    });
    assert.ok(
      levels.start.rain > 0 &&
        levels.paused.rain > 0 &&
        levels.paused.reed === 0 &&
        levels.resumed.reed === levels.start.reed,
    );
    await page.keyboard.press("v");
    await page.waitForFunction(
      async () => (await window.inspect()).state === "suspended",
      undefined,
      { timeout: 2500 },
    );
    await page.evaluate(() => window.engine.dispose());
    assert.equal(await page.locator(".crystal-sound").count(), 0);
  });
});
