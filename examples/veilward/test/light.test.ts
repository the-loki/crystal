import assert from "node:assert/strict";
import { test } from "node:test";
import { cast } from "../cast.ts";
import { trial } from "../combat/test/trial.ts";
import { lanterns } from "../lighting.ts";

test("blade contact throws a brief light onto the shield face nearest the knight", async () => {
  const { game, s } = await trial();
  const actors = cast(game.world, 3, 1);
  const guard = actors.foes[0];
  actors.hero.position = [-1, 0, 4];
  guard.position = [1, 0, 4];
  const sample = (hit: number) => {
    guard.hit = hit;
    return lanterns(s, actors, [0, 1, 3]);
  };
  const resting = sample(0);
  const lit = sample(0.37);
  assert.equal(lit.length, resting.length + 1);
  const light = lit.find(
    ({ position: [x, y, z] }) => x > -1 && x < 1 && y > 0.6 && y < 1.5 && z === 4,
  );
  assert.ok(light && light.intensity > 1);
  assert.deepEqual(sample(0), resting);
  guard.visible = false;
  assert.deepEqual(sample(0.37), sample(0));
});
