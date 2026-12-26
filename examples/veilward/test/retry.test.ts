import assert from "node:assert/strict";
import { test } from "node:test";
import { frameCamera, project } from "../camera.ts";
import { cast } from "../cast.ts";
import { armScale } from "../clearance.ts";
import { trial } from "../combat/test/trial.ts";
import { pose } from "../hero/pose.ts";
import { controls, viewport } from "../hud/layout.ts";

test("a fall names the counter to the last blow and retry clears that advice", async () => {
  const { game, s, hero } = await trial();
  Object.assign(hero.body, { x: 0.25, z: -6.95 });
  hero.kit.resources.health = 1;
  await game.step(52);
  assert.equal(s.phase, "down");
  assert.match(s.message, /parry/i);
  const actors = cast(game.world, s.tick / 60, 1);
  assert.ok(actors.foes.every((f) => f.visible === false));
  game.send({ type: "retry" });
  await game.step();
  assert.equal(s.phase, "play");
  assert.doesNotMatch(s.message, /parry/i);
});

test("the retry panel and button leave the fallen knight, blade and boots visible", async () => {
  const { s, hero, game } = await trial();
  s.phase = "down";
  s.ended = 100;
  for (const [x, z] of [
    [0, -30],
    [0, -13],
    [-14.3, 0],
    [13.92, 3],
    [0, 15.38],
    [4.34, 23],
    [-4.44, 32],
    [0, 36.14],
    [-18.2, 54],
    [0, 72.25],
    [12.6, 66.86],
  ]) {
    s.courtClear = z > 16 ? 0 : -1;
    s.spanClear = z > 33 ? 0 : -1;
    for (let i = 0; i < 8; i++) {
      Object.assign(hero.body, { x, z, yaw: (i * Math.PI) / 4 });
      for (const [w, h] of [
        [2560, 1440],
        [844, 390],
        [390, 844],
        [360, 840],
        [1080, 1036],
      ]) {
        const v = viewport(w, h, false);
        const [retry] = controls(v, { phase: "down", paused: false, hud: true });
        for (const age of [0, 25, 39, 55, 63, 120, 311]) {
          s.tick = s.ended + age;
          const { hero: knight } = cast(game.world, s.tick / 60, 1);
          const { camera } = frameCamera(s, knight, w / h, 1);
          const scale = armScale(s, s.tick, knight.position, camera.position);
          assert.ok(
            scale > 0.997,
            JSON.stringify({ x, z, i, age, w, scale, eye: camera.position }),
          );
          const {
            sockets: { tip, chest, feet },
            bones: { head },
          } = pose(knight);
          for (const p of [tip, chest, ...feet, [head[12], head[13], head[14]] as const]) {
            const at = project(camera.viewProjection, p);
            const clear = at && (v.portrait ? at.y > 0.318 && at.y < retry.y / v.h : at.x > 0.462);
            assert.ok(
              at && at.x > 0.014 && at.x < 0.976 && at.y > 0.059 && at.y < 0.944 && clear,
              JSON.stringify({ at, p, x, z, i, age, w }),
            );
          }
        }
      }
    }
  }
});
