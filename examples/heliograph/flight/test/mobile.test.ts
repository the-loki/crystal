import assert from "node:assert/strict";
import { test } from "node:test";
import { Game } from "@crystal/core";
import { collision, createPhysics, physicsSystem, pose, type Vec3 } from "@crystal/physics";
import { Memory } from "@crystal/resources";
import { createFlight, flight, pilot } from "../index.ts";

const hull = { center: [0, 0, 2], size: [6, 4, 10] } as const;
const moving = {
  name: "barge",
  hulls: [hull],
  at(time: number) {
    return { position: [0, 30, 34 - 15 * time] as Vec3, rotation: [0, Math.PI, 0] as Vec3 };
  },
};
const clear = { spawn: [0, 30, 0] as Vec3, heightAt: () => -20, colliders: [], moving: [moving] };
test("A moving hull blocks only its current sightline and can strike a hovering aircraft", async () => {
  const game = new Game();
  const { world } = game;
  const memory = new Memory();
  const { plugin, physics, id, canWarp, sight } = createFlight(world, { ...clear, memory });
  assert.equal(physics.bodies?.length, 2);
  const vessel = physics.bodies?.find((b) => b.motion === "kinematic");
  assert.ok(vessel);
  const target = { position: [0, 30, 32] as Vec3, heading: 0 };
  assert.ok(!canWarp(target));
  assert.ok(canWarp({ ...target, position: [0, 40, 32] }));
  assert.ok(sight([0, 30, 0], [0, 30, 64]) < 0.45);
  assert.equal(sight([0, 36, 0], [0, 36, 64]), 1);
  const solver = await createPhysics({ ...physics, memory });
  let hit = false;
  game
    .use(physicsSystem(solver))
    .use(plugin)
    .use({
      name: "impact",
      systems: [
        {
          phase: "late",
          run({ events }) {
            for (const { value } of events.read(collision))
              if (
                [value.a, value.b].includes(id) &&
                [value.a, value.b].includes(vessel.id) &&
                value.type === "begin"
              )
                hit = true;
          },
        },
      ],
    });
  try {
    const control = world.require(id, pilot);
    control.warp = target;
    await game.step(1);
    assert.ok(world.require(id, pose).position[2] < 0.1);
    await game.step(59);
    assert.ok(canWarp(target));
    const body = world.require(vessel.id, pose);
    assert.ok(Math.abs(body.position[2] - 17) < 0.005);
    assert.ok(sight([0, 30, 24], [0, 30, 64]) === 1);
    await game.step(60);
    assert.ok(hit);
    assert.ok(world.require(id, pose).position[2] < -1);
    assert.ok(!world.require(id, flight).crashed);
  } finally {
    await game.dispose();
    assert.equal(world.query(pose).size, 0);
    assert.equal(memory.status().count, 0);
  }
});

test("An unsafe launch rolls back all moving hulls before the physics worker starts", () => {
  const game = new Game();
  const memory = new Memory();
  assert.throws(() => createFlight(game.world, { ...clear, spawn: [0, 30, 32], memory }), /Unsafe/);
  assert.equal(game.world.query(pose).size, 0);
  assert.equal(memory.status().count, 0);
});

test("Aircraft passes clear of the sampling boat at 5 m but makes contact with its moving mast below 4 m", async () => {
  const { boatAt, samplerHulls } = await import("../../lagoon/index.ts");
  const {
    position: [x, , z],
  } = boatAt(2.5);
  for (const y of [5, 3.52]) {
    const game = new Game();
    const { id, plugin, physics, moving } = createFlight(game.world, {
      ...clear,
      spawn: [x, y, z],
      moving: [{ name: "sampler", hulls: samplerHulls, at: boatAt }],
    });
    const hit = new Set<number>();
    const solver = await createPhysics(physics);
    game
      .use(physicsSystem(solver))
      .use(plugin)
      .use({
        name: "contact",
        systems: [
          {
            phase: "late",
            run({ events }) {
              for (const { value } of events.read(collision))
                if (value.type === "begin") {
                  if (value.a === id) hit.add(value.b);
                  if (value.b === id) hit.add(value.a);
                }
            },
          },
        ],
      });
    try {
      await game.step(150);
      const [deck, mast] = moving();
      assert.equal(deck.route, "sampler");
      assert.equal(mast.part, 1);
      assert.ok(Math.hypot(deck.position[0] - x, deck.position[2] - z) < 0.08);
      await game.step(35);
      assert.equal(hit.has(mast.id), y < 4);
      assert.equal(hit.size, y < 4 ? 1 : 0);
    } finally {
      await game.dispose();
    }
  }
});
