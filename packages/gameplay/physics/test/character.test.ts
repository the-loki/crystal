import assert from "node:assert/strict";
import { test } from "node:test";
import { type CharacterOptions, createPhysics, type PhysicsWorld } from "@crystal/physics";
import { Memory } from "@crystal/resources";

const actor = { id: 1, position: [0, 0, 0] } as const;
const walk = { id: 1, type: "walk", x: 0, z: 1 } as const;
const ground = {
  id: 2,
  motion: "static",
  position: [0, -0.25, 0],
  shape: { type: "box", halfExtents: [100, 0.25, 100] },
} as const;
function character(world: PhysicsWorld) {
  const value = world.step(0).characters?.[0];
  assert.ok(value);
  return value;
}

test("Virtual capsules climb a curb, report contacts, stop at a wall and are independently ray-testable", async () => {
  const step = {
    ...ground,
    id: 3,
    position: [0, 0.1, 3] as const,
    shape: { type: "box" as const, halfExtents: [3, 0.1, 1.5] as const },
  };
  const wall = {
    ...ground,
    id: 4,
    position: [0, 1.5, 5] as const,
    shape: { type: "box" as const, halfExtents: [3, 1.5, 0.1] as const },
  };
  const memory = new Memory();
  const world = await createPhysics({
    bodies: [ground, step, wall],
    characters: [actor],
    watchContacts: [
      [1, 4],
      [1, 3],
    ],
    memory,
  });
  try {
    assert.equal(world.inspect().characterCount, 1);
    assert.equal(world.raycast([0, 3, 0], [0, -5, 0])?.id, 1);
    assert.equal(world.raycast([0, 3, 0], [0, -5, 0], { exclude: 1 })?.id, 2);
    const frame = world.step(42, [walk]);
    assert.equal(frame.ids.at(-1), 1);
    assert.ok(Math.abs(frame.transforms.at(-6) ?? 0) > 0.15);
    assert.equal(character(world).ground, 3);
    assert.ok(frame.contacts.some((c) => c.type === "begin" && c.b === 3));
    const next = world.step(90);
    assert.ok(next.contacts.some((c) => c.type === "begin" && c.b === 4));
    const z = next.transforms.at(-5) ?? 0;
    assert.ok(z > 4.3 && z < 4.65, String(z));
    assert.ok(character(world).grounded);
    assert.ok(Math.abs(character(world).velocity[2]) < 0.1);
  } finally {
    world.dispose();
  }
  assert.equal(memory.status().count, 0);
});

test("Jump pulses launch once without midair jumping, a teleport clears motion and an explicit yaw permits strafing", async () => {
  const world = await createPhysics({ bodies: [ground], characters: [actor] });
  try {
    const jump = { ...walk, z: 0, jump: true };
    world.step(12, [jump]);
    const up = character(world);
    assert.ok(!up.grounded && up.velocity[1] > 2);
    world.step(1, [jump]);
    assert.ok(character(world).velocity[1] < up.velocity[1]);
    const land = world.step(90);
    assert.ok(Math.abs(land.transforms[8]) < 0.03);
    assert.ok(character(world).grounded);
    const moved = world.step(60, [{ ...walk, x: 1, z: 0, pace: 1.5, yaw: 0 }]);
    assert.ok(moved.transforms[7] > 6 && Math.abs(moved.transforms[11]) < 0.01);
    world.step(20, [walk]);
    const frame = world.step(30, [
      { id: 1, type: "teleport", position: [3, 0, -2], rotation: [0, 1, 0, 0] },
    ]);
    assert.ok(Math.abs(frame.transforms[7] - 3) < 0.02 && Math.abs(frame.transforms[9] + 2) < 0.02);
    assert.ok(Math.abs(frame.transforms[11]) > 0.99);
    assert.throws(() => world.step(1, [walk, { ...walk, x: NaN }]));
    assert.throws(() => world.step(1, [{ id: 1, type: "velocity", velocity: [1, 0, 0] }]));
    assert.throws(() =>
      world.step(1, [{ id: 1, type: "teleport", position: [0, 0, 0], rotation: [1, 0, 0, 0] }]),
    );
  } finally {
    world.dispose();
  }
});

test("Character ground follows a translating platform and vanishes with a streamed collider", async () => {
  const platform = { ...ground, motion: "kinematic" as const };
  const world = await createPhysics({ bodies: [platform], characters: [actor] });
  try {
    world.step(2);
    const frame = world.step(60, [{ type: "move", id: 2, position: [2, -0.25, 0] }]);
    assert.ok(Math.abs(frame.transforms[7] - 2) < 0.1, String(frame.transforms[7]));
    assert.equal(character(world).ground, 2);
    world.updateStatics({ add: [{ id: 9, position: [0, 2, 0], shape: ground.shape }] });
    world.step(15, [{ id: 1, type: "teleport", position: [0, 2.25, 0] }]);
    assert.equal(character(world).ground, 9);
    world.updateStatics({ remove: [9] });
    world.step(5);
    assert.ok(!character(world).grounded);
    world.step(60);
    assert.equal(character(world).ground, 2);
  } finally {
    world.dispose();
  }
});

test("Character configuration enforces unique ids, capsule dimensions, gravity and movement limits", async () => {
  const memory = new Memory();
  for (const change of [
    { height: 0.2 },
    { radius: 0 },
    { id: 2 },
    { position: [NaN, 0, 0] },
    { jumpSpeed: -2 },
    { maxSlope: Math.PI },
    { speed: 1e9 },
    { turnRate: Infinity },
  ]) {
    const person = { ...actor, ...change } as CharacterOptions;
    await assert.rejects(createPhysics({ bodies: [ground], characters: [person], memory }));
  }
  await assert.rejects(createPhysics({ bodies: [], characters: [actor, actor], memory }));
  await assert.rejects(
    createPhysics({ bodies: [], characters: [actor], gravity: [0, 0, 1], memory }),
  );
  assert.equal(memory.status().count, 0);
});

test("A low ceiling cuts a jump short and horizontal motion follows walkable slopes only", async () => {
  const ceiling = { ...ground, id: 3, position: [0, 2.55, 0] as const };
  const room = await createPhysics({ bodies: [ground, ceiling], characters: [actor] });
  try {
    const next = room.step(22, [{ ...walk, z: 0, jump: true }]);
    assert.ok(next.transforms[15] < 0.36);
    assert.ok(character(room).velocity[1] < -1);
  } finally {
    room.dispose();
  }
  for (const angle of [0.4, 1.1]) {
    const slope = {
      ...ground,
      id: 3,
      rotation: [-Math.sin(angle / 2), 0, 0, Math.cos(angle / 2)] as const,
      position: [0, -0.25, 2] as const,
    };
    const world = await createPhysics({ bodies: [ground, slope], characters: [actor] });
    try {
      const snap = world.step(90, [walk]);
      if (angle > 0.8) {
        assert.ok(snap.transforms[16] < 2 && snap.transforms[15] < 0.05);
      } else {
        assert.ok(snap.transforms[16] > 5 && snap.transforms[15] > 1.5);
        assert.ok(Math.abs(character(world).groundNormal[2] + Math.sin(angle)) < 1e-3);
      }
    } finally {
      world.dispose();
    }
  }
});

test("Two walkers block each other and report their unique contact and separation", async () => {
  const world = await createPhysics({
    bodies: [ground],
    characters: [actor, { ...actor, id: 5, position: [0, 0, 6] }],
    watchContacts: [[1, 5]],
  });
  try {
    const snap = world.step(120, [walk, { ...walk, id: 5, z: -1 }]);
    assert.ok(snap.transforms[16] - snap.transforms[9] > 0.65);
    assert.deepEqual(
      snap.contacts.map((c) => c.type),
      ["begin"],
    );
    const split = world.step(25, [
      { ...walk, z: -1 },
      { ...walk, id: 5 },
    ]);
    assert.deepEqual(
      split.contacts.map((c) => c.type),
      ["end"],
    );
  } finally {
    world.dispose();
  }
});

test("A full character set stays within the warmed heap and releases budgets on bad setup and shutdown", async () => {
  const memory = new Memory();
  const characters = Array.from({ length: 64 }, (_, i) => ({
    id: i + 10,
    position: [(i % 8) * 2, 0, Math.floor(i / 8) * 2] as const,
  }));
  const options = { memory, bodies: [ground], characters };
  await assert.rejects(createPhysics({ ...options, characters: [...characters, actor] }), /64/);
  await assert.rejects(createPhysics({ ...options, watchContacts: [[10, 999]] }), /pair/);
  assert.equal(memory.status().count, 0);
  const world = await createPhysics(options);
  try {
    world.step(180);
    const warmed = world.inspect();
    assert.equal(warmed.characterCount, 64);
    assert.equal(warmed.bodyCount, 65);
    assert.equal(warmed.snapshotBytes, 65 * 32 + 64 * 256);
    for (let i = 0; i < 4; i++) {
      const frame = world.step(120);
      assert.equal(frame.characters?.filter((c) => c.grounded).length, 64);
    }
    assert.ok(warmed.freeBytes - world.inspect().freeBytes < 32 * 1024);
  } finally {
    world.dispose();
  }
  assert.equal(memory.status().count, 0);
});
