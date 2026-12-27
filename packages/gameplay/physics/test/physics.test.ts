import assert from "node:assert/strict";
import { dirname, relative, sep } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createPhysics } from "@crystal/physics";

test("A falling ball settles on the floor in a real Jolt world", async (t) => {
  const world = await createPhysics({
    bodies: [
      {
        id: 1,
        motion: "static",
        shape: { type: "box", halfExtents: [8, 0.5, 8] },
        position: [0, -0.5, 0],
      },
      { id: 2, motion: "dynamic", shape: { type: "sphere", radius: 0.5 }, position: [0, 3, 0] },
    ],
  });
  t.after(() => world.dispose());
  const frame = world.step(120);
  assert.equal(frame.tick, 120);
  assert.deepEqual([...frame.ids], [1, 2]);
  assert.ok(Math.abs(frame.transforms[8] - 0.5) < 0.03);
  assert.deepEqual([...frame.transforms.slice(10)], [0, 0, 0, 1]);
});

test("A relative Jolt module URL resolves beside the unbundled physics entry", async (t) => {
  const entry = fileURLToPath(import.meta.resolve("@crystal/physics"));
  const jolt = fileURLToPath(import.meta.resolve("jolt-physics/wasm-compat"));
  const moduleUrl = relative(dirname(entry), jolt).split(sep).join("/");
  const world = await createPhysics({ bodies: [], moduleUrl });
  t.after(() => world.dispose());
  assert.equal(world.step().tick, 1);
});

test("Disposing a world twice is safe and retired worlds reject new work", async () => {
  const world = await createPhysics({ bodies: [] });
  world.dispose();
  assert.throws(() => world.step(0), /disposed/);
  world.dispose();
});

const ball = {
  id: 7,
  motion: "dynamic",
  shape: { type: "sphere", radius: 0.5 },
  position: [0, 0, 0],
} as const;

test("Invalid shapes and duplicate ids never reach the solver", async () => {
  await assert.rejects(createPhysics({ bodies: [ball, ball] }), /duplicate.*7/i);
  await assert.rejects(createPhysics({ bodies: [{ ...ball, id: -1 }] }), /id/i);
  await assert.rejects(
    createPhysics({ bodies: [{ ...ball, position: [0, Infinity, 1] }] }),
    /position/i,
  );
  await assert.rejects(
    createPhysics({ bodies: [{ ...ball, shape: { type: "sphere", radius: 0 } }] }),
    /radius/i,
  );
  await assert.rejects(
    createPhysics({ bodies: [{ ...ball, shape: { type: "box", halfExtents: [1, 1, -0.1] } }] }),
    /halfExtents/i,
  );
});

test("Invalid step counts do not advance the world", async (t) => {
  const world = await createPhysics({ bodies: [ball] });
  t.after(() => world.dispose());
  for (const count of [-1, 0.5, Infinity, NaN]) assert.throws(() => world.step(count), /count/i);
  assert.equal(world.step(0).tick, 0);
});

test("Initial pose and velocity respect gravity and the XY plane at a custom timestep", async (t) => {
  const world = await createPhysics({
    gravity: [0, 0, 0],
    timeStep: 1 / 120,
    bodies: [
      {
        ...ball,
        shape: { type: "capsule", radius: 0.25, halfHeight: 0.5 },
        plane2D: true,
        position: [0, 1, 2],
        rotation: [0, 0, 1, 0],
        velocity: [2, 0, 5],
      },
    ],
  });
  t.after(() => world.dispose());
  const initial = world.step(0);
  assert.deepEqual([...initial.transforms], [0, 1, 2, 0, 0, 1, 0]);
  const { transforms } = world.step(60);
  assert.ok(transforms[0] > 0.98 && transforms[0] <= 1);
  assert.equal(transforms[1], 1);
  assert.equal(transforms[2], 2);
  assert.equal(initial.transforms[0], 0);
});

test("Unsupported timesteps, degenerate rotations and material values fail during setup", async () => {
  await assert.rejects(createPhysics({ bodies: [], timeStep: 0 }), /timeStep/i);
  await assert.rejects(
    createPhysics({ bodies: [{ ...ball, rotation: [0, 0, 0, 0] }] }),
    /rotation/i,
  );
  await assert.rejects(createPhysics({ bodies: [{ ...ball, restitution: 1.1 }] }), /restitution/i);
  await assert.rejects(createPhysics({ bodies: [{ ...ball, mass: 0 }] }), /mass/i);
});

test("A batch applies an impulse once, updates rotation, and stops kinematic motion at its target", async (t) => {
  const world = await createPhysics({
    gravity: [0, 0, 0],
    bodies: [
      { ...ball, mass: 2 },
      { ...ball, id: 8, motion: "kinematic", position: [-5, 0, 0] },
    ],
  });
  t.after(() => world.dispose());
  const first = world.step(60, [
    { type: "impulse", id: 7, impulse: [4, 0, 0] },
    { type: "move", id: 8, position: [-3, 0, 0], rotation: [0, 0, 1, 0] },
  ]);
  assert.ok(first.transforms[0] > 1.9 && first.transforms[0] <= 2);
  assert.ok(Math.abs(first.transforms[7] + 3) < 0.001);
  assert.ok(Math.abs(first.transforms[12]) > 0.999);
  const next = world.step(30, [
    { type: "teleport", id: 7, position: [4, 0, 0], rotation: [0, 1, 0, 0] },
  ]);
  assert.ok(Math.abs(next.transforms[7] + 3) < 0.001);
  assert.equal(next.transforms[0], 4);
  assert.equal(next.transforms[4], 1);
  const last = world.step(10, [{ type: "velocity", id: 7, velocity: [-3, 0, 0] }]);
  assert.ok(last.transforms[0] < 3.6);
});

test("A rejected command batch has no partial effects", async (t) => {
  const world = await createPhysics({ gravity: [0, 0, 0], bodies: [ball] });
  t.after(() => world.dispose());
  assert.throws(
    () =>
      world.step(1, [
        { type: "velocity", id: 7, velocity: [5, 0, 0] },
        { type: "impulse", id: 99, impulse: [1, 1, 1] },
      ]),
    /99/,
  );
  assert.throws(() => world.step(1, [{ type: "move", id: 7, position: [0, 1, 2] }]), /kinematic/);
  const frame = world.step();
  assert.equal(frame.tick, 1);
  assert.equal(frame.transforms[0], 0);
});

test("Raycasts use the nearest shape, its public id, and the finite query segment", async (t) => {
  const world = await createPhysics({
    bodies: [
      { ...ball, id: 0xffffffff },
      { ...ball, id: 8, position: [0, 2, 0] },
    ],
  });
  t.after(() => world.dispose());
  assert.equal(world.raycast([0, 4, 0], [0, -1, 0]), null);
  const hit = world.raycast([0, 4, 0], [0, -5, 0]);
  assert.equal(hit?.id, 8);
  assert.ok(hit && Math.abs(hit.fraction - 0.3) < 1e-5);
  assert.deepEqual(hit.position, [0, 2.5, 0]);
  assert.deepEqual(hit.normal, [0, 1, 0]);
  assert.equal(world.raycast([0, -2, 0], [0, 2, 0])?.id, 0xffffffff);
  assert.throws(() => world.raycast([0, 0, 0], [0, 0, 0]), /direction/);
});

test("A sensor reports both contact edges even when crossing during one batch", async (t) => {
  const world = await createPhysics({
    gravity: [0, 0, 0],
    bodies: [
      { ...ball, id: 10, motion: "static", sensor: true },
      { ...ball, position: [-2, 0, 0], velocity: [4, 0, 0] },
    ],
    watchContacts: [[10, 7]],
  });
  t.after(() => world.dispose());
  const { contacts, transforms } = world.step(60);
  assert.ok(transforms[7] > 1.8);
  assert.deepEqual(
    contacts.map((c) => [c.a, c.b, c.type]),
    [
      [7, 10, "begin"],
      [7, 10, "end"],
    ],
  );
  assert.ok(contacts[0].tick > 0 && contacts[0].tick < contacts[1].tick);
  assert.equal(world.step().contacts.length, 0);
  await assert.rejects(createPhysics({ bodies: [ball], watchContacts: [[7, 8]] }), /contact/i);
});

test("Diagnostics report elapsed ticks, body counts and live WASM memory", async (t) => {
  const world = await createPhysics({ bodies: [ball] });
  t.after(() => world.dispose());
  world.step(3);
  const info = world.inspect();
  assert.equal(info.tick, 3);
  assert.equal(info.bodyCount, 1);
  assert.equal(info.activeBodies, 1);
  assert.equal(info.timeStep, 1 / 60);
  assert.equal(info.threads, 0);
  assert.equal(info.memoryBytes, 128 * 1024 * 1024);
  assert.ok(info.freeBytes > 0 && info.freeBytes < info.memoryBytes);
});

test("Continuous collision detection keeps a fast, spinning ball behind a thin wall", async (t) => {
  const world = await createPhysics({
    gravity: [0, 0, 0],
    bodies: [
      {
        ...ball,
        position: [-1, 0, 0],
        velocity: [120, 0, 0],
        angularVelocity: [1, 0, 0],
        continuous: true,
        shape: { type: "sphere", radius: 0.1 },
      },
      {
        id: 20,
        motion: "static",
        position: [0, 0, 0],
        shape: { type: "box", halfExtents: [0.04, 2, 2] },
      },
    ],
  });
  t.after(() => world.dispose());
  const { transforms } = world.step();
  assert.ok(transforms[0] < 0);
  assert.ok(Math.abs(transforms[3]) > 0.001);
});

test("An off-center impulse spins the body", async (t) => {
  const world = await createPhysics({ gravity: [0, 0, 0], bodies: [{ ...ball, mass: 1 }] });
  t.after(() => world.dispose());
  const frame = world.step(1, [{ type: "impulse", id: 7, impulse: [0, 1, 0], point: [0.5, 0, 0] }]);
  assert.ok(frame.transforms[5] > 0);
});

test("Independent worlds replay the same commands across different render batches", async (t) => {
  const settings = { bodies: [{ ...ball, mass: 1 }] };
  const a = await createPhysics(settings);
  t.after(() => a.dispose());
  const b = await createPhysics(settings);
  t.after(() => b.dispose());
  const launch = [{ type: "impulse", id: 7, impulse: [1, 3, 0] }] as const;
  const frame = a.step(48, launch);
  a.dispose();
  b.step(8, launch);
  assert.deepEqual(b.step(40), frame);
});

test("Repeated queries release temporary Jolt allocations after warmup", async (t) => {
  const world = await createPhysics({ bodies: [ball] });
  t.after(() => world.dispose());
  function query() {
    for (let i = 0; i < 100; i++) world.raycast([0, 2, 0], [0, -4, 0]);
    return world.inspect().freeBytes;
  }
  assert.equal(query(), query());
});

test("A sparse command list is rejected without mutating any body", async (t) => {
  const world = await createPhysics({ bodies: [ball], gravity: [0, 0, 0] });
  t.after(() => world.dispose());
  const commands = [{ type: "velocity", id: 7, velocity: [2, 0, 0] } as const];
  commands.length = 2;
  assert.throws(() => world.step(1, commands));
  assert.equal(world.step().transforms[0], 0);
});

test("A later velocity command supersedes an earlier kinematic target", async (t) => {
  const world = await createPhysics({ bodies: [{ ...ball, motion: "kinematic" }] });
  t.after(() => world.dispose());
  const start = world.step(1, [
    { type: "move", id: 7, position: [0.25, 0, 0] },
    { type: "velocity", id: 7, velocity: [1, 0, 0] },
  ]);
  assert.ok(world.step().transforms[0] > start.transforms[0]);
});

test("linear and angular velocities enter one fixed step and omission preserves rotation", async (t) => {
  const world = await createPhysics({ gravity: [0, 0, 0], bodies: [ball] });
  t.after(() => world.dispose());
  const move = { type: "velocity", id: 7, velocity: [30, 0, 0] } as const;
  assert.throws(
    () => world.step(1, [move, { ...move, angularVelocity: [0, NaN, 0] }]),
    /angularVelocity/,
  );
  assert.equal(world.step(0).tick, 0);
  const first = world.step(1, [{ ...move, angularVelocity: [0, 2, 0] }]).transforms;
  assert.ok(Math.abs(first[0] - 0.5) < 0.002 && first[4] > 0.016);
  const next = world.step(1, [move]).transforms;
  assert.ok(next[4] > first[4] + 0.016);
  const held = world.step(4, [{ ...move, angularVelocity: [0, 0, 0] }]).transforms;
  assert.ok(Math.abs(held[4] - next[4]) < 1e-5);
});
