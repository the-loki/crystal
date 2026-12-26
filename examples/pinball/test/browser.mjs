import assert from "node:assert/strict";
import { verifySound } from "../../sound/test/controls.mjs";

export async function verify(page) {
  await verifySound(page);
  const call = async (id, input = {}) => {
    const result = await page.evaluate(
      ([op, args]) => window.crystal.invoke(op, args),
      [id, input],
    );
    assert.equal(result.ok, true, JSON.stringify(result));
    return result.value;
  };
  const resources = await call("resources.status");
  assert.ok(resources.ram.pinned >= 1536 * 1536 * 4 + 512 * 136);
  assert.ok(resources.vram.pinned >= 1560 * 2470 * 4 + 1536 * 1536 * 4);
  const backing = await call("resources.list", { limit: 128 });
  const labels = backing.items.map((item) => item.label);
  for (const label of [
    "Text atlas",
    "Sprite instances",
    "Pinball enamel",
    "Pinball poster",
    "Particle pool",
    "Particle uniform and instances",
  ])
    assert.ok(labels.includes(label), label);
  assert.ok(labels.some((label) => label.startsWith("Renderer")));
  const step = (count) => call("game.step", { count });
  const read = () => call("pinball.state");
  await call("game.pause");
  await verifyRounds(page, call, step, read);
  await call("pinball.input", { key: "restart", down: true });
  await step(20);
  assert.equal((await read()).phase, "ready");
  await page.keyboard.down("Space");
  await step(24);
  assert.ok((await read()).power > 0.22);
  await page.keyboard.up("Space");
  await step(18);
  const shot = await read();
  assert.equal(shot.phase, "playing");
  assert.ok(shot.ball[1] > -4);
  await step(120);
  assert.ok((await read()).score > 0);
  await page.keyboard.down("a");
  await step(15);
  assert.equal((await read()).bats.left, 1);
  await page.keyboard.up("a");
  await call("pinball.input", { key: "restart", down: true });
  await step(18);
  assert.equal((await read()).score, 0);
  assert.equal((await read()).bats.left, 0);
  await verifyTouch(page, step, read);
  await page.keyboard.press("r");
  await step(3);
  assert.equal((await read()).phase, "ready");
  await verifyTextEntry(page, step, read);
  await verifyDevices(page, step, read);
  await call("gpu.sample", { x: 0, y: 0 });
  const settled = await call("resources.status");
  assert.equal(settled.vram.pending, 0);
  assert.equal(settled.denied, 0);
  assert.equal(settled.errors, 0);
  assert.deepEqual((await call("gpu.inspect")).issues, []);
}

async function verifyRounds(page, call, step, read) {
  const { keyboard } = page;
  const launch = async () => {
    await keyboard.down("Space");
    await step(96);
    await keyboard.up("Space");
  };
  await call("replay.start");
  await launch();
  await step(600);
  await step(355);
  const approach = await read();
  assert.ok(approach.score > 0 && approach.score < approach.goal);
  assert.equal(approach.returned, false);
  await keyboard.down("d");
  await step(12);
  await keyboard.up("d");
  const rebound = await read();
  assert.ok(rebound.ball[1] > approach.ball[1]);
  assert.equal(rebound.returned, true);
  await step(210);
  const win = await read();
  assert.equal(win.phase, "won");
  assert.ok(win.score >= win.goal);
  const tape = await call("replay.finish");
  assert.equal(tape.scene, "pinball/v2");
  assert.equal(tape.events.length, 4);
  assert.deepEqual((await call("gpu.inspect")).issues, []);
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForFunction(() => document.documentElement.dataset.ready === "true");
  await call("replay.play", { tape });
  assert.deepEqual(await read(), win);
  await keyboard.press("r");
  await step(15);
  assert.equal((await read()).returned, false);
  for (let i = 0; i < 3; i++) {
    await launch();
    for (let batch = 0; batch < 6; batch++) {
      await step(600);
      if ((await read()).phase !== "playing") break;
    }
    const drained = await read();
    assert.equal(drained.phase, i === 2 ? "lost" : "ready");
    assert.equal(drained.balls, 2 - i);
    assert.equal(drained.returned, false);
    if (i === 2) assert.ok(drained.score >= drained.goal);
  }
}

async function verifyTouch(page, step, read) {
  const original = page.viewportSize();
  const client = await page.context().newCDPSession(page);
  const touch = (type, points = []) =>
    client.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: points.map((x, i) => ({ x, y: 750, id: i + 1 })),
    });
  try {
    await client.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    await step(2);
    await touch("touchStart", [195]);
    await step(30);
    assert.ok((await read()).power > 0.27);
    await touch("touchEnd");
    await step(10);
    assert.equal((await read()).phase, "playing");
    await touch("touchStart", [60, 328]);
    await step(15);
    assert.deepEqual((await read()).bats, { left: 1, right: 1 });
    await touch("touchCancel");
    await step(20);
    assert.deepEqual((await read()).bats, { left: 0, right: 0 });
  } finally {
    await client.send("Emulation.setTouchEmulationEnabled", { enabled: false });
    await client.detach();
    if (original) await page.setViewportSize(original);
  }
}

async function verifyTextEntry(page, step, read) {
  await page.evaluate(() => {
    const field = document.createElement("input");
    field.id = "name";
    document.body.append(field);
    field.focus({ preventScroll: true });
  });
  try {
    await page.keyboard.type("a d");
    assert.equal(await page.locator("#name").inputValue(), "a d");
  } finally {
    await page.evaluate(() => document.getElementById("name").remove());
  }
  await page.keyboard.press("Control+a");
  await step(6);
  const state = await read();
  assert.equal(state.phase, "ready");
  assert.deepEqual(state.bats, { left: 0, right: 0 });
}

async function verifyDevices(page, step, read) {
  await page.keyboard.down("a");
  await page.keyboard.down("ArrowLeft");
  await page.keyboard.up("a");
  await step(18);
  assert.equal((await read()).bats.left, 1);
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await step(21);
  assert.equal((await read()).bats.left, 0);
  await page.keyboard.up("ArrowLeft");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await page.mouse.move(720, 400);
  await page.mouse.down();
  await step(20);
  assert.ok((await read()).power > 0.15);
  await page.mouse.up();
  await step(4);
  assert.equal((await read()).phase, "playing");
  await verifyPad(page, step, read);
}

async function verifyPad(page, step, read) {
  const pad = (axis, pressed = []) =>
    page.evaluate(
      ([axis, pressed]) => {
        const buttons = Array.from({ length: 10 }, (_, i) => ({ pressed: pressed.includes(i) }));
        Object.defineProperty(navigator, "getGamepads", {
          configurable: true,
          value: () => [
            null,
            axis === null ? null : { connected: true, index: 1, axes: [axis], buttons },
          ],
        });
      },
      [axis, pressed],
    );
  try {
    await pad(0.1);
    await step(15);
    assert.deepEqual((await read()).bats, { left: 0, right: 0 });
    await pad(0.9, [4]);
    await step(18);
    assert.deepEqual((await read()).bats, { left: 1, right: 1 });
    await pad(null);
    await step(20);
    assert.deepEqual((await read()).bats, { left: 0, right: 0 });
    await page.evaluate(() => {
      Object.defineProperty(navigator, "getGamepads", {
        configurable: true,
        value: () => {
          throw new DOMException("Gamepads unavailable", "SecurityError");
        },
      });
    });
    await page.keyboard.down("d");
    await step(15);
    assert.equal((await read()).bats.right, 1);
    await page.keyboard.up("d");
    await pad(0, [9]);
    await step(18);
    assert.equal((await read()).phase, "playing");
    await step(24);
    assert.equal((await read()).phase, "ready");
    await pad(0, [0]);
    await step(18);
    assert.ok((await read()).power > 0.15);
    await pad(0);
    await step(3);
    assert.equal((await read()).phase, "playing");
  } finally {
    await page.evaluate(() => {
      delete navigator.getGamepads;
    });
  }
}
