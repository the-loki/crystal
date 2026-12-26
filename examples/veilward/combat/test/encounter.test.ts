import assert from "node:assert/strict";
import { test } from "node:test";
import { trial } from "./trial.ts";

test("a blade strikes once at contact, with one award for a defeated sentry", async () => {
  const { game, s, hits, hero, foes } = await trial();
  const guard = foes[0];
  Object.assign(hero.body, { x: 0.25, z: -6.95 });
  game.send({ type: "attack", down: true });
  await game.step(17);
  assert.equal(guard.kit.resources.health, 126);
  await game.step(1);
  assert.equal(guard.kit.resources.health, 103);
  assert.equal(s.combo, 1);
  assert.equal(hits.filter((h) => h.kind === "hit").length, 1);
  await game.step(9);
  assert.equal(guard.kit.resources.health, 103);
  await game.step(120);
  assert.ok(guard.body.dead > 0);
  assert.equal(s.kills, 1);
  assert.equal(hits.filter((h) => h.kind === "death").length, 1);
  assert.ok(hero.kit.resources.energy > 30);
});
test("resonance affects each enemy in its radius once and costs the charged meter", async () => {
  const { game, s, hits, hero, foes } = await trial();
  hero.body.z = 0;
  hero.kit.resources.energy = 100;
  game.send({ type: "burst" });
  await game.step(36);
  assert.equal(s.kills, 0);
  await game.step(2);
  assert.equal(s.kills, 4);
  assert.equal(s.bursts, 1);
  assert.equal(hero.kit.resources.energy, 0);
  assert.equal(hits.filter((h) => h.kind === "burst").length, 1);
  assert.ok(foes.slice(4).every((f) => f.kit.resources.health === f.kit.limits.health));
  await game.step(60);
  assert.equal(s.kills, 4);
});
test("flask feedback is emitted only on the healing window", async () => {
  const { game, hero, hits } = await trial();
  hero.kit.resources.health = 13;
  game.send({ type: "heal" });
  await game.step(64);
  assert.equal(hero.kit.resources.health, 69);
  assert.equal(hits.filter((h) => h.kind === "heal").length, 1);
});

test("a committed strike uses the same radius and heading as its marker through contact", async () => {
  const { game, s, hero } = await trial();
  const { warnings, covers } = await import("../threats.ts");
  hero.body.x = 0.25;
  hero.body.z = -6.9;
  await game.step(2);
  const [arc] = warnings(game.world, s);
  assert.ok(covers(arc, hero.body));
  assert.equal(arc.kind, "strike");
  await game.step(33);
  const [contact] = warnings(game.world, s);
  assert.equal(contact.phase, 1);
  assert.equal(contact.yaw, arc.yaw);
  assert.deepEqual(contact.position, arc.position);
  await game.step(1);
  assert.equal(warnings(game.world, s).length, 0);
});
