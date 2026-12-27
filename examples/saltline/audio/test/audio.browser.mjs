import assert from "node:assert/strict";
import { test } from "node:test";
import { build } from "esbuild";
import { withBrowser } from "../../../../scripts/browser.mjs";
import { recordingMode } from "../../../../scripts/record-audio.mjs";

async function open(context, seconds = 0) {
  const source = await build({
    stdin: {
      contents: `
export {createEngine} from "@crystal/engine";
export {createPhysics,physicsSystem} from "@crystal/physics";
export {startGrid,driving,coast} from "./race.ts";
export {createRaceAudio} from "./audio/index.ts";
`,
      resolveDir: "examples/saltline",
    },
    bundle: true,
    write: false,
    format: "esm",
    conditions: ["crystal"],
  });
  const page = await context.newPage();
  if (seconds) await page.addInitScript(recordingMode, { samples: seconds * 48000, rate: 48000 });
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== "http://127.0.0.1") return route.abort();
    if (url.pathname === "/jolt-physics.wasm-compat.js")
      return route.fulfill({
        contentType: "text/javascript",
        path: "packages/gameplay/physics/node_modules/jolt-physics/dist/jolt-physics.wasm-compat.js",
      });
    if (url.pathname === "/main.js")
      return route.fulfill({ contentType: "text/javascript", body: source.outputFiles[0].text });
    return route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><canvas tabindex='0'></canvas>",
    });
  });
  await page.goto("http://127.0.0.1/");
  await page.evaluate(async () => {
    const {
      createEngine,
      createPhysics,
      physicsSystem,
      startGrid,
      driving,
      coast,
      createRaceAudio,
    } = await import("/main.js");
    const engine = await createEngine(document.querySelector("canvas"));
    const { physics } = startGrid(engine.world);
    const solver = await createPhysics(physics);
    engine.use(physicsSystem(solver)).use(driving);
    const audio = createRaceAudio(engine);
    engine.use(audio);
    const agent = engine.connect(["read", "write"]);
    const inspect = async () => {
      const result = await agent.invoke("audio.status", { limit: 64 });
      if (!result.ok) throw Error(result.error.code);
      return result.value;
    };
    Object.assign(window, { engine, audio, inspect, coast });
  });
  return page;
}

test("a Jolt drive renders an unclipped stereo race mix on the recording timeline", async () => {
  await withBrowser(async (context) => {
    const seconds = 50;
    const page = await open(context, seconds);
    const status = await page.evaluate(async (seconds) => {
      const { engine, coast, inspect, crystalOfflineMix } = window;
      // Offline capture starts from a paused render and drives ticks manually.
      window.audio.paused(true);
      await engine.step(180);
      const idle = (await inspect()).voices.find((v) => v.clip === "idle").volume;
      engine.send({ ...coast, gas: 1, boost: true });
      await engine.step(seconds * 60 - 180);
      const status = await inspect();
      const buffer = await crystalOfflineMix.startRendering();
      const left = buffer.getChannelData(0),
        right = buffer.getChannelData(1);
      let peak = 0,
        stereo = 0;
      const levels = [];
      for (let i = 0; i < left.length; i++) {
        peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
        stereo += Math.abs(left[i] - right[i]);
        const k = Math.floor(i / 48000);
        levels[k] = (levels[k] ?? 0) + (left[i] ** 2 + right[i] ** 2) / 96000;
      }
      const before = engine.resources.usage().ram.used;
      await engine.unuse("saltline.audio");
      const released = before - engine.resources.usage().ram.used;
      await engine.dispose();
      return {
        ...status,
        peak,
        idle,
        stereo: stereo / left.length,
        levels: levels.map(Math.sqrt),
        released,
      };
    }, seconds);
    assert.equal(status.state, "offline");
    assert.ok(status.idle > 0);
    assert.equal(status.bytes, status.released);
    assert.equal(status.stolen + status.dropped, 0);
    assert.ok(status.peak < 0.96 && status.peak > 0.25);
    assert.ok(status.stereo > 0.012);
    assert.ok(status.levels.every((rms) => rms > 0.028 && rms < 0.22));
    assert.ok(status.levels[7] > status.levels[1]);
  });
});

test("the keyboard works while the control is hidden and pause fades the motor independently", async () => {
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
      await window.engine.step(3);
      const level = async () =>
        (await window.inspect()).voices.find((v) => v.clip === "idle").volume;
      const before = await level();
      window.audio.paused(true);
      const paused = await level();
      window.audio.paused(false);
      const resumed = await level();
      return { before, paused, resumed };
    });
    assert.ok(levels.before > 0 && levels.paused === 0 && levels.resumed === levels.before);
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
