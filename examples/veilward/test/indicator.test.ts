import assert from "node:assert/strict";
import { test } from "node:test";
import { camera, type Vec3 } from "@crystal/geometry";
import { trial } from "../combat/test/trial.ts";
import { warnings } from "../combat/threats.ts";
import { intent } from "../combat/world.ts";
import { display } from "../display.ts";
import type { CombatStep } from "../fx/types.ts";

function view(
  run: Awaited<ReturnType<typeof trial>>,
  heading: number,
  threats: Pick<CombatStep, "warnings" | "projectiles">,
) {
  const { game, hero } = run;
  const { x, z } = hero.body;
  const eye: Vec3 = [x - Math.sin(heading), 1.31, z - Math.cos(heading)];
  const { viewProjection } = camera({
    position: eye,
    target: [x, 1.31, z],
    aspect: 16 / 9,
    fovY: 0.99,
    near: 0.09,
    far: 120,
  });
  const heads = Array.from({ length: 6 }, () => [0, 0, 0] as const);
  return display(
    game.world,
    heads,
    viewProjection,
    1920,
    1080,
    2,
    { paused: false, touch: false },
    threats,
  ).danger;
}

test("the warning points at the unseen attacker, even when its slam circle is visible", async () => {
  const run = await trial();
  const { s, game, foes, hero } = run;
  for (const foe of foes.slice(0, 5)) foe.body.dead = 1;
  s.kills = 5;
  s.courtClear = s.spanClear = 1;
  s.stage = "heart";
  hero.body.z = 52.5;
  game.world.require(foes[5].id, intent).pattern = 1;
  await game.step(31);
  const strikes = warnings(game.world, s);
  assert.equal(strikes[0]?.kind, "slam");
  const danger = (angle: number) => view(run, angle, { warnings: strikes });
  assert.equal(danger(0), undefined);
  const back = danger(Math.PI);
  assert.ok(back && Math.cos(back.angle) < -0.95 && back.phase > 0.41 && back.phase < 0.67);
  const east = danger(Math.PI * 0.5);
  assert.ok(east && Math.sin(east.angle) > 0.95);
  hero.body.x -= 8;
  assert.equal(danger(Math.PI), undefined);
});

test("the bolt warning tracks only imminent intersections, yields to a closer bolt and clears at defeat", async () => {
  const run = await trial();
  const { x, z } = run.hero.body;
  const shot = (side: number, distance: number, height = 1, miss = 0) => ({
    position: [x + side * distance, height, z + miss] as Vec3,
    velocity: [-side * 13.2, 0, 0] as Vec3,
  });
  const near = shot(1, 2),
    far = shot(-1, 5);
  const cue = (...projectiles: ReturnType<typeof shot>[]) => view(run, 0, { projectiles });
  assert.equal(cue(shot(1, 5, 3), shot(-1, 4, 1, -0.85), shot(-1, 19)), undefined);
  assert.equal(view(run, Math.PI / 2, { projectiles: [near] }), undefined);
  const closer = cue(near, far),
    later = cue(far);
  assert.ok(closer && later && closer.phase > later.phase);
  assert.ok(Math.sin(closer.angle) < -0.95 && Math.sin(later.angle) > 0.95);
  assert.deepEqual(cue(far, near), closer);
  run.s.phase = "down";
  assert.equal(cue(near), undefined);
});
