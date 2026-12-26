import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { verifyScans } from "../../scenery/test/geometry.mjs";
import { verifyLighting } from "../../scenery/test/lighting.mjs";
import { verifySound } from "../../sound/test/controls.mjs";

export async function verify(page) {
  const call = async (id, args = {}) => {
    const r = await page.evaluate(([id, args]) => window.crystal.invoke(id, args), [id, args]);
    assert.ok(r.ok, JSON.stringify(r));
    return r.value;
  };
  const state = () => call("ward.state"),
    step = (count) => call("game.step", { count });
  await verifySound(page);
  await verifyScans(page, call, 6);
  await verifyLighting(call, 3);
  assert.equal((await state()).phase, "title");
  await page.keyboard.press("Enter");
  await page.keyboard.down("w");
  await step(154);
  const start = await state();
  assert.equal(start.stage, "court");
  assert.equal(start.hero.health, 100);
  await page.keyboard.press("q");
  await step(13);
  await page.keyboard.up("w");
  await page.keyboard.down("j");
  await step(22);
  const after = await state();
  assert.equal(after.target, (await call("ward.foe", { slot: 0 })).id);
  assert.ok((await call("ward.foe", { slot: 0 })).health < 126);
  await page.keyboard.up("j");
  await page.keyboard.down("k");
  await step(18);
  assert.equal((await state()).parries, 1);
  await page.keyboard.up("k");
  const [{ value: detail }] = await call("ability.state", { entities: [start.hero.id] });
  assert.ok(detail.resources.energy > 0);
  await step(1);
  await step(1);
  const stats = await call("ward.stats");
  assert.ok(stats.visible > 80 && stats.grove.plants > 4300);
  assert.equal(stats.effects.rejected, 0);
  assert.ok((await call("stage.motion.stats")).valid);
  await call("ward.input", { action: { type: "restart" } });
  await step(1);
  await page.mouse.move(628, 254);
  await page.mouse.down();
  await page.mouse.move(712, 313, { steps: 4 });
  await page.mouse.up();
  await step(1);
  assert.notEqual((await state()).yaw, 0);
  await step(500);
  assert.equal((await state()).stage, "approach");
  assert.deepEqual((await call("gpu.inspect")).issues, []);
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForFunction(() => document.documentElement.dataset.ready === "true");
  const tape = JSON.parse(
    await readFile(new URL("../../replays/veilward.json", import.meta.url), "utf8"),
  );
  await call("replay.play", { tape, mode: "load" });
  for (let t = 0; t < tape.endTick; t += 500) await step(Math.min(500, tape.endTick - t));
  const victory = await state();
  assert.equal(victory.phase, "victory");
  assert.equal(victory.parries, 11);
  assert.equal(victory.deaths, 0);
  assert.equal((await call("ward.stats")).effects.quads, 0, "Clear the beacon at the victory cut");
  assert.equal((await call("resources.status")).denied, 0);
  assert.deepEqual((await call("gpu.inspect")).issues, []);
}
