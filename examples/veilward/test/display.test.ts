import assert from "node:assert/strict";
import { test } from "node:test";
import { trial } from "../combat/test/trial.ts";
import { display } from "../display.ts";

test("the rank seal follows the finishing cut and reports successful parries", async () => {
  const { game, s } = await trial();
  const hud = (time: number) =>
    display(game.world, [], new Float32Array(16), 2560, 1440, time, {
      paused: false,
      touch: false,
    });
  s.ended = 104;
  s.phase = "victory";
  s.parries = 11;
  assert.deepEqual(hud(3).salute, { age: 0, parries: 11 });
  const result = hud(4);
  assert.deepEqual(result.salute, { age: 1, parries: 11 });
  assert.equal(hud(3.5).salute?.age, 0.5);
  assert.deepEqual(hud(4), result);
  s.phase = "title";
  assert.equal(hud(5).salute, undefined);
});

function panel(game: Awaited<ReturnType<typeof trial>>["game"]) {
  const heads = Array.from({ length: 6 }, () => [0, 0, 0] as const);
  return () =>
    display(game.world, heads, new Float32Array(16), 2560, 1440, 0, {
      paused: false,
      touch: false,
    });
}

test("button timing follows the actual perfect guard and evasion windows", async () => {
  const { game, s } = await trial();
  const hud = panel(game);
  game.send({ type: "parry", down: true });
  await game.step();
  for (let i = 0; i < 49; i++) {
    const skill = hud().action;
    assert.equal(skill?.button, "parry", String(i));
    assert.equal(skill?.window, i < 14, String(i));
    await game.step();
  }
  game.send({ type: "parry", down: false });
  await game.step();
  assert.equal(hud().action, undefined);
  game.send({ type: "dodge" });
  await game.step();
  for (let i = 0; i < 35; i++) {
    const skill = hud().action;
    assert.equal(skill?.button, "dodge");
    assert.equal(skill?.window, i >= 2 && i < 25, String(i));
    await game.step();
  }
  assert.equal(hud().action, undefined);
  s.phase = "down";
  assert.equal(hud().action, undefined);
});

test("a combo shows the exact remaining gap and resets at expiry", async () => {
  const { game, s } = await trial();
  const hud = panel(game);
  s.combo = 2;
  s.lastHit = s.tick;
  assert.equal(hud().comboRemaining, 1);
  await game.step(65);
  assert.equal(hud().comboRemaining, 0.5);
  await game.step(64);
  assert.equal(s.combo, 2);
  assert.ok((hud().comboRemaining ?? 0) > 0);
  await game.step();
  assert.equal(s.combo, 0);
  assert.equal(hud().comboRemaining, 0);
});

test("interrupting a sword combo with a burst changes the highlight after spending energy", async () => {
  const { game, hero, s } = await trial();
  const hud = panel(game);
  game.send({ type: "attack", down: true });
  await game.step(39);
  assert.equal(hud().action?.button, "attack");
  assert.equal(hud().action?.stroke, 2);
  game.send({ type: "attack", down: false });
  hero.kit.resources.energy = 100;
  game.send({ type: "burst" });
  await game.step(1);
  assert.equal(hud().energy, 0);
  assert.equal(hud().action?.button, "burst");
  assert.ok(hud().action?.window);
  s.phase = "victory";
  assert.equal(hud().action, undefined);
});
