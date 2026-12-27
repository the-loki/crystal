import assert from "node:assert/strict";
import { test } from "node:test";
import { component, Game } from "@crystal/core";
import {
  bodyVelocity,
  collision,
  createPhysics,
  force,
  physicsSystem,
  pose,
} from "@crystal/physics";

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

test("a fresh world can join mid-game and replacement contacts keep the gameplay tick", async () => {
  const game = new Game();
  const floor = game.world.create(),
    ball = game.world.create();
  const hits: number[] = [];
  game.world.set(ball, pose, { position: [0, 3, 0], rotation: [0, 0, 0, 1] });
  game.use({
    name: "scoring",
    systems: [
      {
        phase: "late",
        run({ events, tick }) {
          for (const { value } of events.read(collision)) {
            assert.equal(value.tick, tick);
            if (value.type === "begin") hits.push(tick);
          }
        },
      },
    ],
  });
  await game.step(3);
  for (const tick of [4, 5]) {
    const solver = await createPhysics({
      bodies: [
        {
          id: floor,
          motion: "static",
          shape: { type: "box", halfExtents: [3, 0.5, 3] },
          position: [0, -0.5, 0],
        },
        {
          id: ball,
          motion: "dynamic",
          shape: { type: "sphere", radius: 0.5 },
          position: [0, 0.48, 0],
        },
      ],
      watchContacts: [[floor, ball]],
    });
    game.use(physicsSystem(solver));
    try {
      await game.step();
      assert.equal(game.tick, tick);
      assert.equal(solver.inspect().tick, 1);
      assert.ok(game.world.singleton(pose).position[1] < 1);
    } finally {
      await game.unuse("physics");
    }
    assert.throws(() => solver.inspect(), /disposed/);
  }
  assert.deepEqual(hits, [4, 5]);
  await game.dispose();
});

test("a previously advanced solver must match the gameplay clock when attached", async () => {
  const game = new Game();
  await game.step(2);
  const solver = await createPhysics({ bodies: [] });
  solver.step();
  game.use(physicsSystem(solver));
  try {
    await assert.rejects(game.step(), /clock/);
    assert.equal(solver.inspect().tick, 1);
  } finally {
    await game.dispose();
  }
});

test("a late phase failure cannot advance the solver twice for one gameplay tick", async () => {
  const game = new Game();
  const solver = await createPhysics({ bodies: [] });
  game.use(physicsSystem(solver)).use({
    name: "failure",
    systems: [
      {
        phase: "late",
        run() {
          throw Error("late failure");
        },
      },
    ],
  });
  try {
    await assert.rejects(game.step(), /late failure/);
    await game.unuse("failure");
    await assert.rejects(game.step(), /tick|clock/);
    assert.equal(game.tick, 0);
    assert.equal(solver.inspect().tick, 1);
  } finally {
    await game.dispose();
  }
});

test("opt-in velocity reports include the post-contact solver result and retire with physics", async () => {
  const game = new Game();
  const { world } = game;
  const id = world.create(),
    wall = world.create();
  world.set(id, pose, { position: [0, 4, 0], rotation: [0, 0, 0, 1] });
  const mover = {
    id,
    position: [0, 4, 0],
    shape: { type: "sphere", radius: 0.5 },
    motion: "dynamic",
    continuous: true,
    velocity: [5, 0, -305],
    reportVelocity: true,
  } as const;
  const solver = await createPhysics({
    bodies: [
      mover,
      {
        id: wall,
        position: [0, 4, -2.2],
        shape: { type: "box", halfExtents: [16, 20, 0.1] },
        motion: "static",
      },
    ],
    gravity: [0, 0, 0],
  });
  assert.equal(solver.step(0).velocities?.length, 1);
  assert.ok(solver.inspect().snapshotBytes > 64);
  game.use(physicsSystem(solver));
  await game.step(2);
  const { velocity, angularVelocity } = world.require(id, bodyVelocity);
  assert.ok(velocity[2] > -1);
  assert.ok(angularVelocity.every(Number.isFinite));
  assert.ok(!world.has(wall, bodyVelocity));
  await game.unuse("physics");
  assert.ok(!world.has(id, bodyVelocity));
  await game.dispose();
});
