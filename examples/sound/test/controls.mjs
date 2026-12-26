import assert from "node:assert/strict";

export async function verifySound(page) {
  const button = page.getByRole("switch", { name: "音效" });
  const slider = page.getByRole("slider", { name: "音效音量" });
  assert.equal(await button.count(), 1);
  const call = async (id, args = {}) =>
    page.evaluate(
      async ({ id, args }) => {
        const result = await window.crystal.invoke(id, args);
        if (!result.ok) throw Error(result.error.code);
        return result.value;
      },
      { id, args },
    );
  const audio = () => call("audio.status");
  const first = await audio();
  assert.equal(first.state, "locked");
  assert.ok(first.clips.length > 0);
  assert.equal(await slider.isVisible(), false);
  await button.evaluate((el) => el.click());
  assert.equal((await audio()).state, "locked");
  await page.locator("canvas").focus();
  for (
    let index = 0;
    index < 9 && !(await button.evaluate((el) => el === document.activeElement));
    index++
  )
    await page.keyboard.press("Tab");
  assert.ok(await button.evaluate((el) => el === document.activeElement));
  await page.keyboard.press("Enter");
  await page.waitForSelector('[role="switch"][aria-checked="true"]');
  assert.equal((await audio()).state, "running");
  const source = await call("audio.play", { clip: first.clips[0].id, loop: true, pan: 0.2 });
  assert.equal(source.played, true);
  assert.equal((await call("audio.stop", { id: source.id })).stopped, true);
  assert.equal(await slider.isVisible(), true);
  await page.keyboard.press("Tab");
  assert.ok(await slider.evaluate((el) => el === document.activeElement));
  await page.keyboard.press("ArrowLeft");
  const value = Number(await slider.inputValue());
  assert.ok(value < 100 && value > 0);
  assert.equal((await audio()).groups.master, value / 100);
  await page.keyboard.press("Escape");
  assert.equal(await slider.isVisible(), false);
  await page.keyboard.press("v");
  await page.waitForSelector('[role="switch"][aria-checked="false"]');
  assert.equal((await audio()).state, "suspended");
  assert.equal((await call("audio.play", { clip: first.clips[0].id })).played, false);
  await page.locator("canvas").focus();
  await button.click();
  await slider.waitFor();
  assert.equal(await page.evaluate(() => document.activeElement?.tagName), "CANVAS");
  await slider.click();
  assert.equal(await page.evaluate(() => document.activeElement?.tagName), "CANVAS");
  await page.keyboard.press("v");
  await page.waitForSelector('[role="switch"][aria-checked="false"]');
  await touchVolume(page, button, slider);
  assert.equal((await call("game.status")).pending, 0);
}

async function touchVolume(page, button, slider) {
  const saved = page.viewportSize();
  const client = await page.context().newCDPSession(page);
  const tap = async (target, factor = 0.5) => {
    const box = await target.boundingBox();
    assert.ok(
      box && box.x >= 0 && box.y >= 0 && box.x + box.width <= 320 && box.y + box.height <= 640,
    );
    const point = { x: box.x + factor * box.width, y: box.y + box.height / 2 };
    await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
    await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  try {
    await client.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 2 });
    await page.setViewportSize({ width: 320, height: 640 });
    await page.waitForFunction(() => document.querySelector("canvas").width === 320);
    await tap(button);
    await slider.waitFor({ timeout: 2000 });
    await tap(slider, 0.28);
    assert.ok(Number(await slider.inputValue()) < 40);
    await tap(button);
    await page.waitForSelector('[role="switch"][aria-checked="false"]');
  } finally {
    await client.send("Emulation.setTouchEmulationEnabled", { enabled: false });
    await client.detach();
    await page.setViewportSize(saved);
    await page.waitForFunction(
      (width) => document.querySelector("canvas").width === width,
      saved.width,
    );
  }
}
