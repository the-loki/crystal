import assert from "node:assert/strict";
import { test } from "node:test";
import { Catalog } from "@crystal/agent";
import { Game } from "@crystal/core";
import {
  characterState,
  createPhysics,
  force,
  physicsSystem,
  pose,
  previousPose,
  type WalkCommand,
} from "@crystal/physics";
import { characterOperations } from "@crystal/physics/agent";
import { controlSystem, walker } from "@crystal/physics/controls";

async function play() {
  const game = new Game<WalkCommand>(),
    world = game.world,
    id = world.create();
  const initial = { position: [0, 0, 0], rotation: [0, 0, 0, 1] } as const;
  const solver = await createPhysics({
    bodies: [
      {
        id: world.create(),
        motion: "static",
        position: [0, -0.5, 0],
        shape: { type: "box", halfExtents: [100, 0.5, 100] },
      },
    ],
    characters: [{ id, position: initial.position }],
  });
  world
    .set(id, pose, { ...initial })
    .set(id, previousPose, { ...initial })
    .set(id, walker, { x: 0, z: 0 });
  game.use(controlSystem()).use(physicsSystem(solver));
  const path: number[][] = [];
  game.use({
    name: "track",
    systems: [
      {
        phase: "late",
        run({ world }) {
          const state = world.get(id, characterState);
          if (state)
            path.push([
              ...world.singleton(pose).position,
              ...state.velocity,
              state.yaw,
              Number(state.grounded),
            ]);
        },
      },
    ],
  });
  return { game, id, world, path };
}

test("Agent movement uses fixed ticks, preserves one jump across messages and replays the same path", async () => {
  const { game, world, id, path } = await play();
  const catalog = new Catalog();
  catalog.install(characterOperations(game));
  const read = catalog.connect(["read"]),
    write = catalog.connect(["write"]);
  const input = { id, x: 1, z: 0, yaw: 0, jump: true };
  assert.ok(!(await read.invoke("physics.walk", input)).ok);
  assert.ok(!(await write.invoke("physics.walk", { ...input, id: 2 })).ok);
  assert.ok(!(await write.invoke("physics.walk", { ...input, pace: 9 })).ok);
  const stop = game.record();
  assert.ok((await write.invoke("physics.walk", input)).ok);
  game.send({ type: "walk", id, x: 1, z: 0, pace: 1.5, yaw: 0 });
  assert.equal(world.singleton(walker).x, 0);
  await game.step(20);
  assert.ok(world.singleton(pose).position[1] > 1);
  assert.ok(!world.singleton(walker).jump);
  assert.equal(world.singleton(characterState).yaw, 0);
  const state = await read.invoke("physics.character", { entities: [id] });
  assert.ok(state.ok);
  assert.match(JSON.stringify(state.value), /groundNormal/);
  await game.step(75);
  const tape = stop();
  assert.ok(world.singleton(characterState).grounded);
  assert.ok(world.singleton(pose).position[0] > 6);
  await game.unuse("physics");
  assert.ok(!world.has(id, characterState));
  await game.dispose();

  const replay = await play();
  try {
    await replay.game.replay(tape);
    assert.deepEqual(replay.path, path);
  } finally {
    await replay.game.dispose();
  }
});

test("Dropping a walker releases motion, teleport cuts history and unlinking pose clears telemetry", async () => {
  const { game, id, world } = await play();
  try {
    game.send({ type: "walk", id, x: 0, z: 1 });
    await game.step(30);
    assert.ok(world.singleton(characterState).velocity[2] > 4.9);
    world.remove(id, walker);
    await game.step(20);
    assert.ok(Math.abs(world.singleton(characterState).velocity[2]) < 0.01);
    game.use({
      name: "checkpoint",
      systems: [
        {
          phase: "update",
          run({ events }) {
            events.emit(force, { type: "teleport", id, position: [0, 0, -20] });
          },
        },
      ],
    });
    await game.step();
    assert.deepEqual(world.singleton(previousPose), world.singleton(pose));
    world.remove(id, pose);
    await game.step();
    assert.ok(!world.has(id, characterState));
  } finally {
    await game.dispose();
  }
});
