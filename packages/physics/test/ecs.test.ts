import assert from "node:assert/strict";
import { test } from "node:test";
import { component, Game } from "@crystal/core";
import { collision, createPhysics, force, physicsSystem, pose } from "../src/index.ts";

test("Jolt commands and contacts run at the ECS step and update only linked entities", async () => {
  const game = new Game();
  const ground = game.world.create(),
    ball = game.world.create();
  const scene = await createPhysics({
    bodies: [
      {
        id: ground,
        motion: "static",
        position: [0, -0.5, 0],
        shape: { type: "box", halfExtents: [20, 0.5, 20] },
      },
      {
        id: ball,
        motion: "dynamic",
        position: [0, 3, 0],
        mass: 1,
        shape: { type: "sphere", radius: 0.5 },
      },
    ],
    watchContacts: [[ground, ball]],
  });
  const hits = component<{ ticks: number[] }>("hits");
  game.world.set(ball, pose, { position: [0, 3, 0], rotation: [0, 0, 0, 1] });
  game.world.set(ground, hits, { ticks: [] });
  game.use(physicsSystem(scene)).use({
    name: "rules",
    requires: ["physics"],
    systems: [
      {
        phase: "input",
        run: ({ tick, events }) => {
          if (tick === 1) events.emit(force, { type: "impulse", id: ball, impulse: [1, 0, 0] });
        },
      },
      {
        phase: "late",
        run: ({ tick, events, world }) => {
          for (const { value } of events.read(collision)) {
            assert.equal(value.tick, tick);
            if (value.type === "begin") world.singleton(hits).ticks.push(tick);
          }
        },
      },
    ],
  });
  try {
    await game.step(120);
    assert.equal(game.tick, scene.inspect().tick);
    assert.equal(game.world.get(ground, pose), undefined);
    assert.ok(game.world.singleton(pose).position[0] > 0.5);
    assert.ok(game.world.singleton(hits).ticks.length > 0);
  } finally {
    await game.dispose();
  }
  assert.throws(() => scene.step(), /disposed/);
});

test("Different physics and gameplay frequencies fail before advancing either clock", async () => {
  const game = new Game({ hz: 30 });
  const solver = await createPhysics({ bodies: [] });
  game.use(physicsSystem(solver));
  try {
    await assert.rejects(game.step(), /clock/);
    assert.equal(game.tick, 0);
    assert.equal(solver.inspect().tick, 0);
    assert.equal(game.paused, true);
  } finally {
    await game.dispose();
  }
});
