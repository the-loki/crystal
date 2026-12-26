import assert from "node:assert/strict";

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
