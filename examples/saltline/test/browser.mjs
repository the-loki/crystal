import assert from "node:assert/strict";
import { verifySound } from "../../sound/test/controls.mjs";

export async function verify(page) {
  const call = async (id, input = {}) => {
    const reply = await page.evaluate(([id, args]) => window.crystal.invoke(id, args), [id, input]);
    assert.ok(reply.ok, JSON.stringify(reply));
    return reply.value;
  };
  const step = (count) => call("game.step", { count }),
    read = () => call("race.state");
  await verifySound(page);
  assert.equal((await read()).phase, "showcase");
  const initial = await call("race.stats");
  assert.ok(initial.visible > 50 && initial.town.buildings > 490 && initial.grove.plants > 10000);
  assert.equal((await call("stage.graph.stats")).selection.resolution, "native");
  await page.keyboard.down("w");
  await step(80);
  assert.equal((await read()).phase, "countdown");
  await step(134);
  assert.equal((await call("race.car", { index: 0 })).telemetry.wheels.length, 4);
  await page.keyboard.down("Space");
  await page.keyboard.down("a");
  await step(21);
  await page.keyboard.up("a");
  await step(100);
  const run = await read();
  assert.equal(run.phase, "race");
  assert.ok(run.player.speed > 15 && run.player.lane > 0.6);
  await page.keyboard.up("Space");
  await page.keyboard.up("w");
  await page.keyboard.press("r");
  await step(3);
  assert.equal((await read()).player.penalty, 1.5);
  await page.keyboard.press("x");
  await step(30);
  assert.equal((await read()).phase, "showcase");
  await page.mouse.move(540, 279);
  await page.mouse.down();
  await page.mouse.move(377, 213);
  await step(1);
  assert.notEqual((await read()).look[0], 0);
  await page.mouse.up();
  await step(1);
  assert.equal((await read()).look[0], 0);
  await page.keyboard.down("w");
  for (let i = 0; i < 6; i++) await step(530);
  await page.keyboard.up("w");
  const final = await read();
  assert.equal(final.phase, "finish");
  assert.equal(final.splits.length, 4);
  assert.equal(final.player.done, final.elapsed);
  assert.equal((await call("resources.status")).denied, 0);
  assert.deepEqual((await call("gpu.inspect")).issues, []);
}
