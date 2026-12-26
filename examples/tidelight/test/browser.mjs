import assert from "node:assert/strict";
import { verifySound } from "../../sound/test/controls.mjs";

export async function verify(page) {
  await verifySound(page);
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
  await call("gpu.sample", { x: 0, y: 0 });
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
  const gardenIds = (list) =>
    list.items.filter((item) => item.label === "The star gardens").map((item) => item.id);
  await page.evaluate(() => window.dispatchEvent(new Event("resize")));
  await call("gpu.sample", { x: 0, y: 0 });
  assert.deepEqual(
    gardenIds(await call("resources.list")),
    gardenIds(backing),
    "Same-size resize keeps the existing texture",
  );
  await verifyResize(page, call, resources);
  await verifyTouchRuns(page, call);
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

// Recorded portrait taps: CSS x, y, steps before the next tap, optional second finger on dash.
const reefRoute = [
  [282, 286, 18, true],
  [244, 403, 72],
  [116, 338, 36, true],
  [104, 509, 54],
  [104, 509, 18, true],
  [200, 592, 54],
  [98, 215, 18, true],
  [171, 424, 72],
  [171, 424, 18, true],
  [262, 522, 72],
  [308, 645, 36, true],
  [133, 603, 54],
  [133, 603, 18, true],
  [291, 350, 72],
  [291, 350, 54, true],
  [250, 207, 18, true],
  [284, 391, 72],
  [284, 391, 18, true],
  [313, 524, 72],
  [220, 613, 36, true],
  [95, 533, 72],
  [146, 445, 18, true],
  [106, 340, 54],
];

async function verifyTouchJourney(page, call) {
  const client = await page.context().newCDPSession(page);
  const touch = (type, touchPoints = []) =>
    client.send("Input.dispatchTouchEvent", { type, touchPoints });
  async function tap(x, y, count, dash) {
    const aim = { x, y, id: 1 };
    await touch("touchStart", [aim]);
    if (dash) await touch("touchStart", [aim, { x: 335, y: 790, id: 2 }]);
    await touch("touchEnd");
    await call("game.step", { count });
  }
  try {
    await client.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 2 });
    await call("tide.restart");
    await tap(...reefRoute[0]);
    const first = await call("tide.status");
    assert.equal(first.total, 1);
    assert.ok(first.player.cooldown > 0 && first.player.shield > 0);
    for (const gesture of reefRoute.slice(1)) await tap(...gesture);
    const finish = await call("tide.status");
    assert.equal(finish.mode, "won");
    assert.equal(finish.stage, 3);
    assert.equal(finish.total, 18);
    await tap(195, 510, 1);
    const reset = await call("tide.status");
    assert.equal(reset.mode, "swimming");
    assert.deepEqual([reset.stage, reset.hearts, reset.total], [1, 3, 0]);
  } finally {
    await client.send("Emulation.setTouchEmulationEnabled", { enabled: false });
    await client.detach();
  }
}

async function resize(page, call, size) {
  await page.setViewportSize(size);
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  await call("gpu.sample", { x: 0, y: 0 });
  return call("resources.status");
}

async function verifyTouchRuns(page, call) {
  const original = page.viewportSize();
  async function run() {
    await verifyTouchJourney(page, call);
    await call("gpu.sample", { x: 0, y: 0 });
    return call("resources.status");
  }
  try {
    await resize(page, call, { width: 390, height: 844 });
    const first = await run();
    const next = await run();
    assert.equal(next.ram.used, first.ram.used);
    assert.equal(next.vram.used, first.vram.used);
    assert.equal(next.vram.pending, 0);
    assert.equal(next.count, first.count);
  } finally {
    if (original) await resize(page, call, original);
  }
}

async function verifyResize(page, call, start) {
  const original = page.viewportSize();
  if (!original) return;
  try {
    const phone = await resize(
      page,
      call,
      original.width > 600 ? { width: 390, height: 844 } : { width: 1280, height: 720 },
    );
    assert.equal(phone.count, start.count);
    assert.equal(phone.vram.pending, 0);
    assert.equal(phone.ram.used, start.ram.used);
    assert.ok(phone.vram.peak > start.vram.used);
  } finally {
    const restored = await resize(page, call, original);
    assert.equal(restored.vram.used, start.vram.used);
    assert.equal(restored.count, start.count);
  }
}
