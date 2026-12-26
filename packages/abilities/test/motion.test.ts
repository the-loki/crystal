import assert from "node:assert/strict";
import { test } from "node:test";
import {
  abilities,
  abilitySystem,
  applyEffect,
  hasTag,
  loadout,
  type SkillRequest,
} from "@crystal/abilities";
import { Game } from "@crystal/core";
import {
  createPhysics,
  force,
  physicsSystem,
  pose,
  type Vec3,
  vehicleState,
} from "@crystal/physics";

test("A sprint and charged acceleration drive a character and two Jolt cars through a single world", async () => {
  const game = new Game<SkillRequest>(),
    world = game.world;
  const hero = world.create(),
    car = world.create(),
    control = world.create(),
    track = world.create();
  const start = (id: number, position: Vec3) => {
    world.set(id, pose, { position, rotation: [0, 0, 0, 1] });
    return { id, position };
  };
  const chassis = (id: number, x: number) =>
    ({
      ...start(id, [x, 1, 0]),
      motion: "dynamic",
      mass: 1200,
      continuous: true,
      shape: { type: "box", halfExtents: [0.86, 0.25, 1.95] },
    }) as const;
  const solver = await createPhysics({
    characters: [{ ...start(hero, [0, 0, 0]), acceleration: 80 }],
    vehicles: [{ id: car }, { id: control }],
    bodies: [
      chassis(car, -5),
      chassis(control, 5),
      {
        id: track,
        motion: "static",
        position: [0, -0.5, 0],
        friction: 1.2,
        shape: { type: "box", halfExtents: [40, 0.5, 120] },
      },
    ],
  });
  const runner = loadout({ skills: { dash: { duration: 12, grants: ["move.sprint"] } } });
  const motor = loadout({
    resources: { charge: 0 },
    limits: { charge: 20 },
    skills: { turbo: { duration: 30, cost: { charge: 20 }, grants: ["engine.boost"] } },
  });
  world.set(hero, abilities, runner).set(car, abilities, motor);
  game
    .use(abilitySystem())
    .use({
      name: "control",
      systems: [
        {
          phase: "update",
          run(step) {
            if (step.tick === 1)
              applyEffect(step, car, { id: "charge", every: 10, delta: { charge: 5 } });
            if (hasTag(runner, "move.sprint"))
              step.events.emit(force, { id: hero, type: "walk", x: 0, z: 1, pace: 2 });
            for (const id of [car, control])
              step.events.emit(force, { id, type: "drive", throttle: 1, steer: 0 });
            if (hasTag(motor, "engine.boost"))
              step.events.emit(force, {
                type: "impulse",
                id: car,
                impulse: [0, 0, 1200 * 10 * step.dt],
              });
          },
        },
      ],
    })
    .use(physicsSystem(solver));
  try {
    game.send({ entity: hero, skill: "dash" });
    game.send({ entity: car, skill: "turbo" });
    await game.step(60);
    assert.equal(motor.lastRejection?.reason, "resource");
    assert.equal(motor.resources.charge, 20);
    const z = world.get(hero, pose)?.position[2] ?? 0;
    assert.ok(z > 1.4 && z < 2.5);
    game.send({ entity: car, skill: "turbo" });
    await game.step();
    assert.equal(motor.resources.charge, 0);
    await game.step(30);
    const fast = world.get(car, vehicleState),
      normal = world.get(control, vehicleState);
    assert.ok(fast && normal);
    assert.ok(fast.speed > normal.speed + 2, JSON.stringify([fast.speed, normal.speed]));
    assert.equal(motor.resources.charge, 15);
    assert.ok(!hasTag(motor, "engine.boost"));
    assert.equal(world.get(hero, pose)?.position[2], z);
  } finally {
    await game.dispose();
  }
});
