import assert from "node:assert/strict";

export async function verify(page) {
  const call = (id, args = {}) =>
    page.evaluate(
      async (data) => {
        const result = await window.crystal.invoke(data.id, data.args);
        if (!result.ok) throw Error(JSON.stringify(result.error));
        return result.value;
      },
      { id, args },
    );
  const clock = await call("game.status");
  await call("game.pause");
  await call("tide.restart");
  await call("game.step");
  const resources = await call("resources.status");
  assert.ok(resources.ram.pinned >= 2048 * 2048 * 4);
  assert.ok(resources.vram.pinned >= 2 * 2048 * 2048 * 4);
  const backing = await call("resources.list");
  const labels = backing.items.map((item) => item.label);
  for (const label of [
    "Text atlas",
    "Sprite instances",
    "Tidelight atlas",
    "The star gardens",
    "The blue shelf",
    "Tidelight controls",
  ])
    assert.ok(labels.includes(label), label);
  assert.equal(backing.items.filter((item) => item.label === "The star gardens").length, 1);
  await verifyResize(page, call, resources);
  const start = await call("tide.status");
  assert.equal(start.stage, 1);
  await call("tide.aim", start.shells[0]);
  await call("game.step", { count: 80 });
  const found = await call("tide.status");
  assert.equal(found.collected, 1);
  await page.keyboard.press("Space");
  await call("game.step", { count: 3 });
  assert.ok((await call("tide.status")).player.cooldown > 0);
  await page.keyboard.press("KeyP");
  await call("game.step");
  assert.equal((await call("tide.status")).mode, "paused");
  await page.keyboard.press("KeyR");
  await call("game.step");
  assert.equal((await call("tide.status")).mode, "swimming");
  await page.locator("canvas").focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(() => document.activeElement?.tagName), "A");
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await call("game.step");
  assert.equal((await call("tide.status")).mode, "paused");
  await page.keyboard.press("Escape");
  await call("game.step");
  const { width, height } = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
  await page.mouse.click(width / 2, height / 2);
  await call("game.step");
  assert.ok((await call("tide.status")).player.following);
  await page.keyboard.down("ArrowRight");
  await call("game.step", { count: 10 });
  await page.keyboard.up("ArrowRight");
  const player = (await call("tide.status")).player;
  assert.ok(!player.following);
  assert.ok(width < height ? player.y > start.player.y : player.x > start.player.x);
  const gpu = await call("gpu.inspect");
  assert.equal(gpu.lost, false);
  assert.deepEqual(gpu.issues, []);
  const pixel = await call("gpu.sample", {
    x: Math.floor(gpu.width / 2),
    y: Math.floor(gpu.height / 2),
  });
  assert.ok(pixel.rgba[2] > 15);
  await call("tide.restart");
  await call("game.step");
  if (!clock.paused) await call("game.resume");
}

async function verifyResize(page, call, start) {
  const original = page.viewportSize();
  if (!original) return;
  const resize = async (size) => {
    await page.setViewportSize(size);
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    await call("gpu.sample", { x: 0, y: 0 });
    return call("resources.status");
  };
  try {
    const phone = await resize(
      original.width > 600 ? { width: 390, height: 844 } : { width: 1280, height: 720 },
    );
    assert.equal(phone.count, start.count);
    assert.equal(phone.vram.pending, 0);
    assert.equal(phone.ram.used, start.ram.used);
    assert.ok(phone.vram.peak > start.vram.used);
  } finally {
    const restored = await resize(original);
    assert.equal(restored.vram.used, start.vram.used);
    assert.equal(restored.count, start.count);
  }
}
