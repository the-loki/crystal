import assert from "node:assert/strict";
import { test } from "node:test";
import { build } from "esbuild";
import { withBrowser } from "../../../../scripts/browser.mjs";

test("native overlays render, hit, resize and release their atlas on budget failure or teardown", async () => {
  const bundle = await build({
    stdin: {
      contents: `
export {createWardHud} from "./hud/index.ts";
export {Memory} from "@crystal/resources";
export {openGPU,readPixels} from "../../packages/render/gpu/src/index.ts";
`,
      resolveDir: "examples/veilward",
    },
    write: false,
    bundle: true,
    format: "esm",
    conditions: ["crystal"],
  });
  await withBrowser(async (context) => {
    const page = await context.newPage();
    await page.route("**/*", (route) =>
      route.request().url().endsWith("/hud.js")
        ? route.fulfill({ contentType: "text/javascript", body: bundle.outputFiles[0].text })
        : route.fulfill({ contentType: "text/html", body: "<!doctype html>" }),
    );
    await page.goto("http://127.0.0.1/");
    const result = await page.evaluate(inspectHud, base);
    assert.equal(result.error, undefined);
    assert.ok(result.denied && result.limited === 0 && result.remaining === 0);
    assert.equal(result.cta, "start");
    assert.equal(result.stick, "move");
    assert.equal(result.attack, "attack");
    assert.equal(result.radius, 54);
    assert.ok(result.bright > 13000 && result.soft > 2600, JSON.stringify(result));
    assert.ok(result.title.drawCalls < 35 && result.play.drawCalls < 45, JSON.stringify(result));
    assert.ok(
      result.warning.sprites > result.play.sprites &&
        result.warning.drawCalls <= result.play.drawCalls + 3,
    );
    assert.ok(result.jade > 600 && result.vermilion > 1200, JSON.stringify(result));
    assert.ok(result.screens.every((count) => count > 3000));
    assert.equal(result.untouched, true, "the results veil covers the knight");
    assert.ok(result.resultDraws < 43);
    assert.equal(result.clear.sprites, 0);
    for (const [off, active] of result.traces)
      assert.ok(active > off + 256, JSON.stringify(result.traces));
  });
});

const base = {
  phase: "title",
  stage: "approach",
  hud: true,
  paused: false,
  touch: false,
  time: 0,
  elapsed: 22,
  health: 0.64,
  stamina: 0.74,
  energy: 0.51,
  combo: 4,
  best: 8,
  kills: 4,
  deaths: 2,
  flasks: 2,
  damage: 0,
  parry: 0,
  flash: 0,
  message: "",
  targets: [],
};

async function inspectHud(base) {
  const { createWardHud, Memory, openGPU, readPixels } = await import("/hud.js");
  const surface = await openGPU(new OffscreenCanvas(1, 1));
  const { device } = surface;
  device.pushErrorScope("validation");
  const format = "rgba8unorm";
  const limited = new Memory({ vram: 256 });
  let denied = false;
  try {
    createWardHud(device, format, limited);
  } catch (error) {
    denied = error.name === "BudgetError";
  }
  const memory = new Memory();
  const hud = createWardHud(device, format, memory);
  const target = device.createTexture({
    format,
    size: [2560, 1440],
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  const draw = (extra = {}, width = 2560, height = 1440) => {
    const encoder = device.createCommandEncoder();
    const view = target.createView();
    encoder
      .beginRenderPass({
        colorAttachments: [{ view, loadOp: "clear", clearValue: [0, 0, 0, 1], storeOp: "store" }],
      })
      .end();
    const stats = hud.draw(encoder, view, width, height, { ...base, ...extra });
    device.queue.submit([encoder.finish()]);
    return stats;
  };
  const title = draw();
  const cta = hud.hit(628, 1004);
  const pixels = await readPixels(device, target, { x: 80, y: 230, width: 1060, height: 780 });
  let bright = 0,
    soft = 0;
  for (let i = 0; i < pixels.data.length; i += 4) {
    if (pixels.data[i] > 195) bright++;
    if (pixels.data[i] > 70 && pixels.data[i] < 130) soft++;
  }
  const duel = {
    phase: "play",
    stage: "warden",
    boss: { health: 0.61, stage: 2 },
    targets: [{ x: 1280, y: 400, health: 0.45, lock: true, boss: true }],
  };
  const play = draw(duel);
  const warning = draw({ ...duel, danger: { angle: Math.PI, phase: 0.81 } });
  const corner = await readPixels(device, target, { x: 32, y: 32, width: 720, height: 210 });
  let jade = 0,
    vermilion = 0;
  for (let i = 0; i < corner.data.length; i += 4) {
    const [r, g, b] = corner.data.subarray(i, i + 3);
    if (r > 140 && r > g * 1.8) vermilion++;
    if (g > 145 && g > r * 1.4 && b > 120) jade++;
  }
  const traces = [];
  for (const [touch, x, y] of [
    [false, 2296, 1294],
    [true, 2070, 1029],
  ]) {
    const trace = [];
    for (const action of [undefined, { button: "parry", progress: 0.17, window: true }]) {
      draw({ phase: "play", touch, action });
      const sample = await readPixels(device, target, {
        x: x - 57,
        y: y - 57,
        width: 114,
        height: 114,
      });
      let count = 0;
      for (let i = 0; i < sample.data.length; i += 4) {
        const [r, g, b] = sample.data.subarray(i, i + 3);
        if (g > 136 && g > r * 1.4 && b > 120) count++;
      }
      trace.push(count);
    }
    traces.push(trace);
  }
  const screens = [];
  for (const scene of [{ phase: "play", paused: true }, { phase: "down" }, { phase: "victory" }]) {
    draw(scene);
    const sample = await readPixels(device, target, {
      x: scene.paused ? 776 : 131,
      y: 208,
      width: 1008,
      height: 774,
    });
    let count = 0;
    for (let i = 0; i < sample.data.length; i += 4) if (sample.data[i] > 162) count++;
    screens.push(count);
  }
  const victory = draw({ phase: "victory", salute: { age: 2.1, parries: 11 } });
  const region = await readPixels(device, target, { x: 1664, y: 128, width: 728, height: 1216 });
  const untouched = region.data.every((n, i) => i % 4 === 3 || n === 0);
  const clear = draw({ phase: "play", hud: false });
  for (let i = 0; i < 105; i++) {
    draw(
      {
        phase: ["play", "down", "victory", "title"][i % 4],
        paused: i % 7 === 2,
        flash: 1,
        message: `雨幕遗庭 · 玄铁守卫展开锁时结界，蓄力反击或翻滚离开危险区域 ${i}`,
        elapsed: i * 1.2,
        energy: 1,
        combo: i,
        health: 0,
      },
      512,
      288,
    );
  }
  draw({ phase: "play", touch: true, stick: { x: 90, y: 720, dx: 200, dy: 22 } }, 390, 844);
  const stick = hud.hit(90, 720);
  const attack = hud.hit(320, 766);
  const radius = hud.stickRadius;
  hud.destroy();
  hud.destroy();
  target.destroy();
  await device.queue.onSubmittedWorkDone();
  const error = await device.popErrorScope();
  surface.destroy();
  return {
    screens,
    traces,
    untouched,
    resultDraws: victory.drawCalls,
    jade,
    vermilion,
    title,
    play,
    warning,
    clear,
    cta,
    stick,
    attack,
    radius,
    bright,
    soft,
    error: error?.message,
    denied,
    limited: limited.status().count,
    remaining: memory.status().count,
  };
}
