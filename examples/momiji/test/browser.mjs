import assert from "node:assert/strict";
import { verifySound } from "../../sound/test/controls.mjs";

async function hierarchy(call, after = 0) {
  const { items, more } = await call("resources.list", { after, limit: 128 });
  const pyramid = items.find((item) => item.label === "Hierarchical depth");
  if (pyramid) return pyramid.vram;
  return more ? hierarchy(call, items.at(-1).id) : 0;
}

async function preview(page, call) {
  const { data } = await call("gpu.preview", { maxWidth: 256, maxHeight: 192 });
  return page.evaluate(async (encoded) => {
    const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
    const image = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    const canvas = new OffscreenCanvas(image.width, image.height);
    const context = canvas.getContext("2d");
    context.drawImage(image, 0, 0);
    image.close();
    return [...context.getImageData(0, 0, canvas.width, canvas.height).data];
  }, data);
}

export async function verify(page) {
  await verifySound(page);
  const call = (id, args = {}) =>
    page.evaluate(
      async ({ id, args }) => {
        const result = await window.crystal.invoke(id, args);
        if (!result.ok) throw Error(JSON.stringify(result.error));
        return result.value;
      },
      { id, args },
    );
  const step = (count) => call("game.step", { count });
  const status = () => call("garden.state");
  await call("game.pause");
  const regular = await call("garden.stats");
  assert.equal(regular.fireworks.active, 0);
  const baseline = await preview(page, call);
  assert.deepEqual(regular.taa, { enabled: false });
  assert.ok(!regular.graph.passes.includes("TemporalAA"));
  assert.equal(regular.occlusionLevels, 0);
  assert.equal(regular.occluded, 0);
  const url = new URL(page.url());
  url.searchParams.set("occlusion", "1");
  await page.goto(url.href, { waitUntil: "networkidle" });
  await page.waitForFunction(
    () => document.documentElement.dataset.ready === "true" && window.crystal,
  );
  assert.equal((await call("replay.start")).scene, "momiji/v1-occlusion");
  await call("replay.finish");
  const guarded = await call("garden.stats");
  const image = await preview(page, call);
  assert.equal(image.length, baseline.length);
  const difference = image.reduce((sum, v, i) => sum + Math.abs(v - baseline[i]), 0) / image.length;
  assert.ok(difference < 1, `Visible image diverged by ${difference} levels per channel`);
  assert.ok(guarded.occlusionLevels > 0 && guarded.occluded > 0);
  assert.equal(guarded.visible + guarded.occluded, regular.visible);
  assert.equal(guarded.frustumCulled, regular.frustumCulled);
  assert.equal(guarded.instances, guarded.visible + guarded.occluded + guarded.frustumCulled);
  assert.ok(guarded.occludedTriangles > 0 && guarded.occludedTriangles < guarded.triangles);
  assert.equal((await status()).occlusion, true);
  const resident = await hierarchy(call);
  assert.ok(resident > 0);
  await call("garden.occlusion", { enabled: false });
  assert.equal((await status()).occlusion, true);
  await step(1);
  const off = await call("garden.stats");
  assert.equal((await status()).occlusion, false);
  assert.equal(off.occluded, 0);
  assert.equal(off.occlusionLevels, 0);
  assert.equal(await hierarchy(call), 0);
  await call("garden.occlusion", { enabled: true });
  await step(1);
  assert.ok((await call("garden.stats")).occluded > 0);
  assert.equal(await hierarchy(call), resident);
  await page.keyboard.press("1");
  await step(1);
  assert.equal((await status()).selected, 0);
  await page.keyboard.down("Space");
  await step(37);
  await page.keyboard.up("Space");
  await step(1);
  assert.deepEqual((await status()).lit, [true, false, false]);
  for (const [site, steps] of [
    [1, 27],
    [2, 46],
  ]) {
    await call("garden.focus", { site });
    await call("garden.hold", { active: true });
    await step(steps);
    await call("garden.hold", { active: false });
    await step(72);
  }
  const state = await status();
  assert.ok(state.won && state.night);
  const stats = await call("garden.stats");
  assert.ok(stats.lights.lights > 60 && stats.lights.dropped === 0);
  assert.ok(stats.visible > 5000 && stats.visible <= stats.instances);
  assert.ok(stats.triangles > 1000000 && stats.particles.alive > 0);
  await page.keyboard.press("p");
  await step(120);
  const end = await status();
  assert.ok(end.won && end.night && end.photo && end.festival > 3);
  assert.equal(await page.getByRole("switch", { name: "音效" }).isVisible(), false);
  const show = await call("garden.stats");
  assert.ok(show.fireworks.active >= 2 && show.fireworks.bytes > 0 && show.particles.dropped === 0);
  const festival = await preview(page, call);
  let trails = 0;
  for (let i = 0; i < festival.length / 4; i += 4) {
    const x = (i / 4) % 256;
    if (x > 110 && x < 176 && festival[i] > 155 && festival[i] > festival[i + 2] * 1.15) trails++;
  }
  assert.ok(trails > 25, "The finale is missing above the lake");
  await preview(page, call);
  assert.equal((await status()).festival, end.festival);
  assert.deepEqual((await call("garden.stats")).fireworks, show.fireworks);
  await page.keyboard.press("p");
  await step(1);
  await page.keyboard.press("r");
  await step(1);
  assert.equal((await status()).won, false);
  assert.equal((await call("garden.stats")).fireworks.bytes, 0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => new Promise(requestAnimationFrame));
  await step(2);
  await page.mouse.click(195, 800);
  await step(1);
  assert.equal((await status()).selected, 1);
  await page.mouse.move(219, 801);
  await page.mouse.down();
  await step(27);
  await page.mouse.up();
  await step(1);
  assert.ok((await status()).lit[1]);
  const memory = await call("resources.status");
  assert.equal(memory.denied, 0);
  // Collect the previous shadow feedback after switching back to daylight.
  await call("gpu.sample", { x: 1, y: 1 });
  await call("gpu.sample", { x: 1, y: 1 });
  const pages = await call("garden.pages");
  assert.ok(pages.shadow.feedback > 0 && pages.tiles.failed === 0);
  const size = { width: 2560, height: 1440 };
  await page.setViewportSize(size);
  await page.evaluate(() => new Promise(requestAnimationFrame));
  await step(1);
  const { width, height } = await call("gpu.inspect");
  assert.deepEqual({ width, height }, size);
  assert.equal((await call("resources.status")).denied, 0);
  await temporal(page, call, url);
  await atmosphere(page, call, url);
}

async function temporal(page, call, url) {
  await page.setViewportSize({ width: 960, height: 600 });
  url.searchParams.set("taa", "1");
  url.searchParams.set("gpuTiming", "1");
  await page.goto(url.href, { waitUntil: "networkidle" });
  await page.waitForFunction(
    () => document.documentElement.dataset.ready === "true" && window.crystal,
  );
  const stats = () => call("garden.taa.stats");
  const sample = () => call("garden.taa.sample", { x: 76, y: 19 });
  const scene = await call("garden.stats");
  assert.equal(scene.taa.enabled, true);
  assert.equal(scene.taa.historyBytes, 960 * 600 * 24);
  assert.ok(scene.occluded > 0 && scene.occlusionLevels > 0);
  assert.deepEqual(scene.graph.passes, [
    "Reflection",
    "Forward",
    "TemporalAA",
    "Grade",
    "Fireflies",
  ]);
  const start = await stats();
  assert.equal(start.valid, true);
  const game = await call("game.status");
  assert.equal(game.paused, true);
  const mode = await call("trace.configure", { enabled: true, gpu: true });
  const pixels = await preview(page, call);
  if (mode.gpu === "available") {
    const detail = await call("trace.frame", { sequence: 1 });
    const parent = detail.passes.find((pass) => pass.name === "TemporalAA");
    assert.ok(parent);
    assert.deepEqual(
      detail.gpuPasses
        .filter((pass) => pass.plugin === parent.plugin && pass.parent === parent.id)
        .map((pass) => pass.name),
      ["TAA accumulate", "TAA restore"],
    );
  }
  await call("trace.configure", { enabled: false });
  assert.ok(pixels.some((v, i) => i % 4 === 0 && v > 120));
  const capture = await stats();
  assert.equal(capture.frames, start.frames + 1);
  assert.notDeepEqual(capture.jitter, start.jitter);
  assert.equal((await call("game.status")).tick, game.tick);
  const pixel = await sample();
  assert.ok(pixel.age > 1 && pixel.color.every(Number.isFinite));
  assert.equal(pixel.frame, capture.frames);
  assert.equal((await stats()).frames, capture.frames);
  assert.equal((await call("garden.taa.reset")).valid, false);
  await call("gpu.sample", { x: 100, y: 140 });
  assert.equal((await sample()).age, 1);
  assert.equal((await stats()).lastReset, "manual");
  await call("garden.time");
  await call("game.step", { count: 1 });
  assert.equal((await stats()).lastReset, "renderer");
  assert.equal((await stats()).sinceReset, 1);
  await call("garden.focus", { site: 0 });
  await call("game.step", { count: 90 });
  assert.equal((await stats()).sinceReset, 1);
  await call("garden.occlusion", { enabled: false });
  await call("game.step", { count: 1 });
  assert.equal((await call("garden.stats")).occlusionLevels, 0);
  assert.equal((await stats()).sinceReset, 2);
  await page.setViewportSize({ width: 477, height: 711 });
  await page.waitForFunction(() => document.querySelector("canvas").width === 477);
  await preview(page, call);
  const resized = await stats();
  assert.equal(resized.historyBytes, 477 * 711 * 24);
  assert.equal(resized.lastReset, "resize");
  assert.equal((await call("resources.status")).denied, 0);
  // Collect the previous shadow feedback after switching back to daylight.
  await call("gpu.sample", { x: 1, y: 1 });
  await call("gpu.sample", { x: 1, y: 1 });
  const pages = await call("garden.pages");
  assert.equal(pages.shadow.feedbackErrors, 0);
  assert.equal(pages.tiles.failed, 0);
}

async function atmosphere(page, call, url) {
  await page.setViewportSize({ width: 1280, height: 720 });
  url.searchParams.delete("taa");
  url.searchParams.set("tsr", "1");
  url.searchParams.set("fog", "volume");
  url.searchParams.set("exposure", "auto");
  await page.goto(url.href, { waitUntil: "networkidle" });
  await page.waitForFunction(() => document.documentElement.dataset.ready === "true");
  const stats = () => call("garden.stats");
  const frame = () => call("game.step", { count: 1 });
  const initial = await stats();
  assert.equal(initial.tsr.enabled, true);
  assert.equal(initial.tsr.renderWidth, 853);
  assert.equal(initial.tsr.renderHeight, 480);
  assert.equal(initial.tsr.width, 1280);
  assert.equal(initial.tsr.height, 720);
  assert.equal(initial.taa.enabled, false);
  assert.equal(initial.fog.mode, "volume");
  assert.ok(initial.fog.volumes >= 3);
  assert.ok(initial.fog.gridBytes > 0);
  assert.deepEqual(initial.graph.passes, [
    "Reflection",
    "Forward",
    "Volumetric fog",
    "TSR",
    "Grade",
    "Fireflies",
  ]);
  const sky = await call("garden.fog.sample", { x: 10, y: 8, z: 20 });
  assert.ok(sky.transmittance < 1 && sky.transmittance > 0);
  assert.ok(sky.scattering.every(Number.isFinite));
  assert.ok((await call("garden.exposure.stats")).enabled);
  const pre = await call("garden.graph.preview", {
    selection: { fog: "height", resolution: "performance", bloom: "off" },
  });
  assert.ok(pre.passes.includes("Height fog") && !pre.passes.includes("Volumetric fog"));
  assert.equal((await stats()).graph.revision, pre.revision);
  await call("garden.graph.select", { revision: pre.revision, selection: pre.selection });
  await frame();
  const after = await stats();
  assert.equal(after.tsr.renderWidth, 640);
  assert.equal(after.tsr.renderHeight, 360);
  assert.equal(after.tsr.sinceReset, 1);
  assert.equal(after.fog.gridBytes, 0);
  assert.equal(after.post.transients.vram, 0);
  assert.equal(after.fog.mode, "height");
  const opaque = await preview(page, call);
  await call("garden.fog.set", { mode: "off" });
  await frame();
  const light = await preview(page, call);
  const diff = light.reduce((s, v, i) => s + Math.abs(v - opaque[i]), 0) / light.length;
  assert.ok(diff > 1, `Atmosphere changed average channels by only ${diff}`);
  assert.equal((await call("resources.status")).denied, 0);
}
