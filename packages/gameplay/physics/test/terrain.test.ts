import assert from "node:assert/strict";
import { test } from "node:test";
import { Game } from "@crystal/core";
import {
  createPhysics,
  force,
  interpolatePose,
  physicsSystem,
  pose,
  previousPose,
  type Ray,
  type Shape,
  triangleMesh,
} from "@crystal/physics";
import { BudgetError, Memory } from "@crystal/resources";

function slope() {
  const vertices = new Float32Array(4 * 12);
  for (const [i, p] of [
    [-5, 0, -5],
    [-5, 0, 5],
    [5, 2, 5],
    [5, 2, -5],
  ].entries())
    vertices.set(p, 12 * i);
  return triangleMesh({ vertices, indices: new Uint32Array([0, 1, 2, 0, 2, 3]) });
}

const base = { id: 1, position: [0, 0, 0], motion: "static" } as const;
const ball = {
  id: 2,
  motion: "dynamic",
  position: [0, 3, 0],
  shape: { type: "sphere", radius: 0.5 },
} as const;

test("Indexed terrain uses consistent outward normals, ordered rays, exclusion and live replacement", async () => {
  const memory = new Memory(),
    shape = slope();
  const options = { bodies: [{ ...base, shape }, ball], memory, watchContacts: [[1, 2]] as const };
  const pending = createPhysics(options);
  shape.indices.fill(0);
  const world = await pending;
  try {
    const down = { origin: [0, 4, 0], direction: [0, -6, 0] } as const;
    const up = { origin: [0, -2, 0], direction: [0, 5, 0], exclude: 2 } as const;
    const results = world.raycasts([down, { ...down, exclude: 2 }, up, { ...up, backFaces: true }]);
    assert.deepEqual(
      results.map((hit) => hit?.id),
      [2, 1, undefined, 1],
    );
    assert.ok(
      results[1] &&
        Math.abs(results[1].position[1] - 1) < 1e-6 &&
        Math.abs(results[1].normal[1] - 0.98058) < 0.0001,
    );
    assert.deepEqual(results[1], world.raycast(down.origin, down.direction, { exclude: 2 }));
    assert.throws(() => world.raycasts(Array<Ray>(257).fill(down)), /256/);
    assert.throws(() => world.raycast(down.origin, down.direction, { exclude: 42 }), /body/);
    assert.ok(world.step(60).contacts.some((hit) => hit.type === "begin"));
    const overlay = { id: 5, position: [0, 2, 0] as const, shape: slope() };
    world.updateStatics({ add: [overlay] });
    assert.equal(world.raycast(down.origin, down.direction, { exclude: 2 })?.id, 5);
    assert.throws(
      () => world.updateStatics({ remove: [5], add: [{ ...overlay, shape }] }),
      /triangle/,
    );
    assert.equal(world.raycast(down.origin, down.direction, { exclude: 2 })?.id, 5);
    world.updateStatics({ remove: [5] });
    assert.equal(world.raycast(down.origin, down.direction, { exclude: 2 })?.id, 1);
  } finally {
    world.dispose();
  }
  assert.equal(memory.status().count, 0);
});

test("Mesh source and peak copy budgets reject malformed or oversized arrays before Jolt starts", async () => {
  const source = slope(),
    { indices, positions } = source;
  const memory = new Memory();
  const bad: Shape[] = [
    { ...source, indices: new Uint32Array([0, 1, 4]) },
    { ...source, indices: new Uint32Array([1, 1, 2]) },
    { ...source, positions: positions.slice(1) },
    { ...source, positions: positions.map(() => NaN) },
    { ...source, positions: new Float32Array(new SharedArrayBuffer(positions.byteLength)) },
    { ...source, indices: indices.slice(0, 4) },
    { ...source, indices: new Uint32Array(3 * 131073) },
  ];
  for (const shape of bad)
    await assert.rejects(createPhysics({ memory, bodies: [{ ...base, shape }] }));
  await assert.rejects(createPhysics({ memory, bodies: [{ ...ball, shape: source }] }), /static/);
  assert.equal(memory.status().count, 0);
  const thin = new Memory({ ram: 136 * 1024 ** 2 + 512 + 60 });
  await assert.rejects(
    createPhysics({ memory: thin, bodies: [{ ...base, shape: source }] }),
    BudgetError,
  );
  assert.equal(thin.status().count, 0);
  const world = await createPhysics({ bodies: [], memory: thin });
  try {
    assert.throws(
      () => world.updateStatics({ add: [{ id: 3, shape: source, position: [0, 0, 0] }] }),
      BudgetError,
    );
    assert.equal(world.inspect().streamedBodies, 0);
  } finally {
    world.dispose();
  }
  assert.equal(thin.status().count, 0);
});

test("Fixed pose interpolation uses the short quaternion arc and teleports break history", async () => {
  const game = new Game();
  const id = game.world.create();
  const initial = { position: [0, 0, 0], rotation: [0, 0, 0, 1] } as const;
  game.world.set(id, pose, { ...initial }).set(id, previousPose, { ...initial });
  const worker = await createPhysics({
    bodies: [{ ...ball, id, motion: "kinematic", position: [0, 0, 0] }],
  });
  game.use(physicsSystem(worker)).use({
    name: "input",
    systems: [
      {
        phase: "update",
        run({ events, tick }) {
          if (tick === 1)
            events.emit(force, {
              type: "move",
              id,
              position: [1, 0, 0],
              rotation: [0, -Math.SQRT1_2, 0, -Math.SQRT1_2],
            });
          if (tick === 2) events.emit(force, { type: "teleport", id, position: [40, 0, 0] });
        },
      },
    ],
  });
  try {
    await game.step();
    const middle = interpolatePose(game.world, id, 0.5);
    assert.ok(Math.abs(middle.position[0] - 0.5) < 1e-6);
    assert.ok(Math.abs(middle.rotation[1] - Math.sin(Math.PI / 8)) < 1e-6);
    await game.step();
    assert.equal(interpolatePose(game.world, id, 0.3).position[0], 40);
    game.world.remove(id, previousPose);
    assert.equal(interpolatePose(game.world, id, 0).position[0], 40);
    assert.throws(() => interpolatePose(game.world, id, NaN));
    assert.throws(() => interpolatePose(game.world, 100, 1));
  } finally {
    await game.dispose();
  }
});

test("High-speed continuous bodies stay on a tiled road and retired acceleration data is reused", async () => {
  const tile = {
    type: "mesh",
    positions: new Float32Array([-5, 0, -5, -5, 0, 5, 5, 0, 5, 5, 0, -5]),
    indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
  } as const;
  const world = await createPhysics({
    bodies: [
      { ...ball, position: [0, 0.51, -3], continuous: true, friction: 0, velocity: [0, 0, 55] },
    ],
  });
  const pieces = Array.from({ length: 8 }, (_, i) => {
    const vertices = new Float32Array(48);
    for (let k = 0; k < 4; k++)
      vertices.set([tile.positions[k * 3], 0, tile.positions[k * 3 + 2] + 10 * i], 12 * k);
    return { vertices, indices: tile.indices };
  });
  const shape = triangleMesh(...pieces);
  assert.equal(shape.positions.length, 18 * 3);
  const road = [{ id: 10, position: [0, 0, 0] as const, shape }];
  try {
    world.updateStatics({ add: road });
    const frame = world.step(75);
    assert.ok(frame.transforms[2] > 60 && Math.abs(frame.transforms[1] - 0.5) < 0.04);
    const remove = road.map((t) => t.id);
    const stream = () => {
      for (let i = 0; i < 25; i++) world.updateStatics({ add: road, remove });
      return world.inspect().freeBytes;
    };
    stream();
    assert.ok(Math.abs(stream() - stream()) < 1024);
    world.updateStatics({ remove });
  } finally {
    world.dispose();
  }
});
