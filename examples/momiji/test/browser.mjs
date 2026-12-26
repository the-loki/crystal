import assert from "node:assert/strict";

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
  const baseline = await preview(page, call);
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
  await page.keyboard.press("r");
  await step(1);
  assert.equal((await status()).won, false);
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
  const pages = await call("garden.pages");
  assert.ok(pages.shadow.feedback > 0 && pages.tiles.failed === 0);
}
