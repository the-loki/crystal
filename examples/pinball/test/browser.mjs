import assert from "node:assert/strict";

export async function verify(page) {
  const call = async (id, input = {}) => {
    const result = await page.evaluate(
      ([op, args]) => window.crystal.invoke(op, args),
      [id, input],
    );
    assert.equal(result.ok, true, JSON.stringify(result));
    return result.value;
  };
  const step = (count) => call("game.step", { count });
  const read = () => call("pinball.state");
  await call("game.pause");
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
  assert.deepEqual((await call("gpu.inspect")).issues, []);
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
    await touch("touchEnd");
    await step(20);
    assert.deepEqual((await read()).bats, { left: 0, right: 0 });
  } finally {
    await client.send("Emulation.setTouchEmulationEnabled", { enabled: false });
    await client.detach();
    if (original) await page.setViewportSize(original);
  }
}
