import assert from "node:assert/strict";
import { test } from "node:test";
import { active, intent } from "../world.ts";
import { trial } from "./trial.ts";

async function shrine() {
  const game = await trial(),
    { s, foes } = game;
  for (const foe of foes.slice(0, 4)) foe.body.dead = 1;
  s.kills = 4;
  s.courtClear = 1;
  s.stage = "bridge";
  game.hero.body.z = 18;
  return game;
}
test("the wing launches from its muzzle after charging, and its bolt can be sidestepped", async () => {
  for (const avoid of [true, false]) {
    const { game, hero, hits } = await shrine();
    await game.step(90);
    const shot = hits.find((h) => h.kind === "launch");
    assert.ok(shot && shot.position[1] > 0.3 && shot.position[2] > 24);
    assert.equal(hero.kit.resources.health, 100);
    if (avoid) game.send({ type: "move", forward: 0, left: -1 });
    await game.step(68);
    assert.equal(hero.kit.resources.health, avoid ? 100 : 87);
  }
});
async function sanctum() {
  const run = await shrine(),
    { s, foes, hero } = run;
  s.spanClear = 1;
  s.stage = "heart";
  s.kills = 5;
  foes[4].body.dead = 1;
  hero.body.z = 52.5;
  return { ...run, boss: foes[5] };
}
test("jumping clears the first axe sweep, standing in its arc takes damage", async () => {
  for (const jump of [true, false]) {
    const { game, boss, hero } = await sanctum();
    await game.step(21);
    assert.equal(active(boss)?.skill, "sweep");
    if (jump) game.send({ type: "jump" });
    await game.step(27);
    assert.equal(hero.kit.resources.health, jump ? 100 : 76);
  }
});
test("axe slam hits its announced circle once and a fatal blow restores the inner shrine", async () => {
  const { game, boss, hero, s, hits } = await sanctum();
  game.world.require(boss.id, intent).pattern = 1;
  hero.kit.resources.health = 20;
  await game.step(58);
  assert.equal(active(boss)?.skill, "slam");
  assert.equal(s.phase, "play");
  await game.step(4);
  assert.equal(hits.filter((h) => h.kind === "slam").length, 1);
  assert.equal(s.phase, "down");
  game.send({ type: "retry" });
  await game.step();
  assert.equal(s.kills, 5);
  assert.equal(s.stage, "heart");
  assert.equal(s.deaths, 1);
});
test("a weakened timekeeper unfolds and aims a storm at the recorded position", async () => {
  const { game, boss, hero, s, hits } = await sanctum();
  boss.kit.resources.health = 640;
  await game.step(8);
  assert.equal(active(boss)?.skill, "awaken");
  assert.equal(s.fury, true);
  await game.step(122);
  assert.equal(active(boss)?.skill, "storm");
  const z = hero.body.z;
  hero.body.z -= 7;
  await game.step(73);
  const flashes = hits.filter((h) => h.kind === "lightning");
  assert.ok(flashes.length >= 3);
  assert.equal(flashes[0].position[2], z);
  assert.equal(hero.kit.resources.health, 100);
});
test("the final blow settles exactly once, freezes time and never accepts further attacks", async () => {
  const { game, boss, s, hits } = await sanctum();
  boss.kit.resources.health = 20;
  game.send({ type: "attack", down: true });
  await game.step(30);
  const elapsed = s.elapsed;
  assert.equal(s.phase, "victory");
  await game.step(195);
  assert.equal(s.elapsed, elapsed);
  assert.equal(s.kills, 6);
  assert.equal(hits.filter((h) => h.kind === "victory").length, 1);
});

test("the awakening flight crosses the arena instead of trapping the knight below the axe", async () => {
  const { game, boss } = await sanctum();
  const { x, z } = boss.body;
  boss.kit.resources.health = 635;
  await game.step(59);
  assert.ok(boss.body.y > 1.4);
  await game.step(59);
  assert.equal(boss.body.y, 0);
  assert.ok(Math.hypot(boss.body.x - x, boss.body.z - z) > 7.5);
  assert.ok(Math.hypot(boss.body.x, boss.body.z - 54) < 16.6);
});

test("the timekeeper retreats laterally after a counter and has to close the gap again", async () => {
  const { game, s, boss, hero } = await sanctum();
  await game.step(38);
  game.send({ type: "parry", down: true });
  await game.step(44);
  assert.equal(s.parries, 1);
  assert.ok(Math.abs(boss.body.x) > 2.7);
  assert.ok(Math.hypot(boss.body.x - hero.body.x, boss.body.z - hero.body.z) > 5);
});

test("an explicit checkpoint retry preserves the route, an intentional restart clears it", async () => {
  const { game, s } = await sanctum();
  await game.step(12);
  game.send({ type: "retry" });
  await game.step();
  assert.equal(s.stage, "heart");
  assert.equal(s.kills, 5);
  game.send({ type: "restart" });
  await game.step();
  assert.equal(s.stage, "approach");
  assert.equal(s.kills, 0);
});
