import assert from "node:assert/strict";
import { test } from "node:test";
import { active } from "../world.ts";
import { trial } from "./trial.ts";

async function duel() {
  const run = await trial(),
    { game, s, hero, foes } = run;
  Object.assign(hero.body, { x: 0.25, z: -6.95 });
  await game.step();
  assert.equal(s.stage, "court");
  const guard = foes[0];
  assert.equal(active(guard)?.skill, "strike");
  return { ...run, guard };
}
test("a sentry commits to its facing and cannot hit outside its closing arc", async () => {
  const { game, hero, guard } = await duel();
  const yaw = guard.body.yaw;
  await game.step(22);
  hero.body.x = 3.52;
  await game.step(23);
  assert.equal(hero.kit.resources.health, 100);
  assert.equal(guard.body.yaw, yaw);
});
test("a direct blow, a held guard and a last moment deflection yield distinct outcomes", async () => {
  for (const response of ["exposed", "brace", "deflect"]) {
    const { hero, game, s, hits, guard } = await duel();
    const press = () => game.send({ type: "parry", down: true });
    if (response === "brace") press();
    await game.step(27);
    if (response === "deflect") press();
    await game.step(15);
    const meter = hero.kit.resources;
    if (response === "exposed") {
      assert.ok(meter.health < 90);
      assert.equal(hits.filter((h) => h.kind === "hurt").length, 1);
    } else if (response === "brace") {
      assert.ok(meter.health > 90 && meter.stamina < 90);
      assert.equal(s.parries, 0);
      assert.ok(hits.some((h) => h.kind === "block"));
    } else {
      assert.equal(meter.health, 100);
      assert.ok(guard.kit.resources.health < 90 && guard.body.stun > s.tick);
      assert.equal(s.parries, 1);
      assert.ok(meter.energy >= 25 && hits.some((h) => h.kind === "parry"));
    }
  }
});
test("evading through a closing strike protects the knight during its invulnerable window", async () => {
  const { game, hero } = await duel();
  await game.step(26);
  game.send({ type: "dodge" });
  await game.step(12);
  assert.equal(hero.kit.resources.health, 100);
});
test("the courtyard stays closed while defenders live and a fall can be retried", async () => {
  const { game, s, hero } = await trial();
  game.send({ type: "move", left: 0, forward: 1 });
  await game.step(460);
  assert.equal(s.stage, "court");
  assert.ok(hero.body.z <= 15.38);
  await game.step(1550);
  assert.equal(s.phase, "down");
  assert.equal(s.deaths, 1);
  game.send({ type: "retry" });
  await game.step();
  assert.equal(s.deaths, 1);
  assert.equal(s.phase, "play");
  assert.ok(s.elapsed > 10);
  game.send({ type: "restart" });
  await game.step();
  assert.equal(s.deaths, 0);
});
test("lock-on does not switch to the bridge sentinel through a closed seal", async () => {
  const { game, hero, s, foes } = await trial();
  hero.body.z = 15.2;
  for (const foe of foes.slice(0, 3)) foe.body.dead = 1;
  foes[3].body.z = -9.1;
  game.send({ type: "lock" });
  await game.step();
  assert.notEqual(s.target, s.foes[4]);
});
