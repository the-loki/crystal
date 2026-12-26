import assert from "node:assert/strict";
import { test } from "node:test";
import { Game } from "@crystal/core";
import { frameCamera, project } from "../camera.ts";
import { cast } from "../cast.ts";
import { startWard } from "../combat/index.ts";
import { trial } from "../combat/test/trial.ts";
import { foeSockets } from "../foes/index.ts";

test("the title is a quiet portrait with the actor clear of the lettering", () => {
  const game = new Game();
  const s = startWard(game.world);
  const actors = cast(game.world, 0, 1);
  assert.equal(s.phase, "title");
  assert.ok(actors.foes.every((f) => f.visible === false));
  const { camera } = frameCamera(s, actors.hero, 16 / 9, 1);
  const badge = project(camera.viewProjection, [-0.33, 1.48, 16.91]);
  assert.ok(badge && badge.x > 0.57 && badge.x < 0.84);
});

test("the display and the hero follow the same pose at half a fixed update", async () => {
  const { game, s, hero } = await trial();
  game.send({ type: "move", forward: 1, left: 0 });
  await game.step(62);
  const sample = (t: number) => {
    const { hero: actor } = cast(game.world, s.tick / 60, t);
    const { camera } = frameCamera(s, actor, 16 / 9, t);
    return { z: actor.position[2], eye: camera.position[2] };
  };
  const a = sample(0),
    b = sample(0.5),
    c = sample(1);
  assert.equal(c.z, hero.body.z);
  assert.ok(Math.abs(b.z - (a.z + c.z) * 0.5) < 1e-6);
  assert.ok(Math.abs(b.eye - (a.eye + c.eye) * 0.5) < 1e-5);
});

test("the close range boss camera holds both the knight and the warden in view", async () => {
  const { game, s, hero } = await trial();
  s.stage = "warden";
  s.entered = 0;
  s.tick = 160;
  hero.body.z = 52.6;
  for (const aspect of [16 / 9, 4 / 3, 9 / 19.5]) {
    const { hero: actor } = cast(game.world, 2.6, 1);
    const { camera } = frameCamera(s, actor, aspect, 1);
    for (const p of [
      [0, 0.2, 52.6],
      [0, 1.9, 52.6],
      [0, 6.42, 55.6],
    ] as const) {
      const pixel = project(camera.viewProjection, p);
      assert.ok(
        pixel && pixel.x > 0.1 && pixel.x < 0.9 && pixel.y > 0.012 && pixel.y < 0.992,
        JSON.stringify({ p, pixel }),
      );
    }
    assert.equal(project(camera.viewProjection, [0, 2, 30]), undefined);
  }
});
test("guard, parry and burst display the expected action on one simulation step", async () => {
  const { game, s, hero } = await trial();
  const pose = () => cast(game.world, s.tick / 60, 1).hero;
  game.send({ type: "parry", down: true });
  await game.step(4);
  assert.equal(pose().action, "guard");
  s.riposte = s.tick;
  assert.equal(pose().action, "parry");
  game.send({ type: "parry", down: false });
  await game.step(40);
  hero.kit.resources.energy = 100;
  game.send({ type: "burst" });
  await game.step(36);
  assert.equal(pose().action, "burst");
  assert.ok(Math.abs((pose().phase ?? 0) - 0.5) < 0.025);
});

test("the health bar clears the hero's boots and the raised storm hand stays visible", async () => {
  const { game, s, hero } = await trial();
  s.stage = "warden";
  s.entered = 0;
  s.tick = 233;
  hero.body.z = 53.19;
  const { hero: actor } = cast(game.world, 3.89, 1);
  const { camera } = frameCamera(s, actor, 16 / 9, 1);
  const feet = project(camera.viewProjection, [0, 0, 53.19]);
  const fist = project(camera.viewProjection, [0, 8.58, 55.6]);
  assert.ok(feet && feet.y < 0.845, JSON.stringify(feet));
  assert.ok(fist && fist.y > 0.008, JSON.stringify(fist));
});
test("a finisher stays on the last combat angle until the defeated warden drops", async () => {
  const { game, s, hero } = await trial();
  hero.body.z = 52.6;
  s.stage = "warden";
  s.phase = "victory";
  s.ended = 160;
  s.tick = 170;
  const view = () => frameCamera(s, cast(game.world, s.tick / 60, 1).hero, 16 / 9, 1);
  assert.ok(view().camera.position[2] < hero.body.z);
  s.tick = 252;
  assert.ok(view().camera.position[2] > hero.body.z);
});

test("the duelling camera separates helmets and leaves paving below both feet", async () => {
  const { s } = await trial();
  s.stage = "court";
  s.tick = 180;
  for (const yaw of [0, 0.81, 2.42, -1.36]) {
    s.yaw = s.previousYaw = yaw;
    const forward = Math.cos(yaw);
    const left = Math.sin(yaw);
    const hero = { position: [0, 0, 0] as const, yaw, time: 3 };
    const { camera } = frameCamera(s, hero, 16 / 9, 1);
    const knight = project(camera.viewProjection, [0, 1.91, 0]);
    const boots = project(camera.viewProjection, [0, 0, 0]);
    const sentry = project(camera.viewProjection, [1.45 * left, 1.91, 1.45 * forward]);
    assert.ok(knight && sentry && sentry.x - knight.x > 0.073, JSON.stringify({ knight, sentry }));
    assert.ok(boots && boots.y < 0.88);
    assert.ok(boots.y - knight.y > 0.36);
  }
});

test("a locked overhead strike keeps both the raised axe and the knight in frame", async () => {
  const { s } = await trial();
  s.stage = "warden";
  s.tick = 250;
  s.target = s.foes[5];
  const hero = { position: [0, 0, 47] as const, yaw: 0, time: 3 };
  for (const aspect of [16 / 9, 4 / 3, 9 / 19.5]) {
    for (let i = 19; i <= 59; i++) {
      const boss = {
        position: [0, 0, 48.78] as const,
        yaw: Math.PI,
        action: "slam" as const,
        phase: i / 97,
        time: 3,
      };
      const { camera } = frameCamera(s, hero, aspect, 1, boss);
      const peak = project(camera.viewProjection, foeSockets(5, boss).tip);
      const boots = project(camera.viewProjection, hero.position);
      assert.ok(peak && peak.y > 0.037, JSON.stringify({ aspect, i, peak }));
      assert.ok(boots && boots.y < 0.85);
    }
  }
});
