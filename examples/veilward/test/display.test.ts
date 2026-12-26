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
