import assert from "node:assert/strict";
import { test } from "node:test";
import { cast } from "../cast.ts";
import { trial } from "../combat/test/trial.ts";
import { conditions, lanterns } from "../lighting.ts";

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

test("sunlit paving gives way to blue shade on the crossing without a cut at either seal", async () => {
  const { game, s } = await trial();
  const actors = cast(game.world, 3, 1);
  function sample(z: number) {
    actors.hero.position = [0, 0, z];
    return conditions(s, actors);
  }
  const court = sample(0),
    span = sample(24),
    shrine = sample(52);
  assert.ok(court.environment.sunColor[0] > span.environment.sunColor[0] * 1.48);
  assert.ok(shrine.environment.sunColor[0] > span.environment.sunColor[0]);
  assert.ok(span.fog.color[2] > court.fog.color[2] * 1.1);
  let last = sample(-26);
  for (let z = -25.89; z < 56; z += 0.11) {
    const now = sample(z);
    for (let i = 0; i < 3; i++)
      assert.ok(Math.abs(now.environment.sunColor[i] - last.environment.sunColor[i]) < 0.075);
    last = now;
  }
});
