import assert from "node:assert/strict";
import { test } from "node:test";
import { createPhysics, type PhysicsWorld, type VehicleOptions } from "@crystal/physics";
import { Memory } from "@crystal/resources";

const floor = {
  id: 1,
  motion: "static",
  position: [0, -0.5, 0],
  friction: 1.2,
  shape: { type: "box", halfExtents: [500, 0.5, 500] },
} as const;
const car = {
  id: 2,
  motion: "dynamic",
  position: [0, 0.95, 0],
  mass: 1200,
  continuous: true,
  shape: { type: "box", halfExtents: [0.86, 0.25, 1.95] },
} as const;
const gas = { type: "drive", id: 2, throttle: 1, steer: 0 } as const;

function vehicle(world: PhysicsWorld, id = 2) {
  const row = world.step(0).vehicles?.find((v) => v.id === id);
  assert.ok(row);
  return row;
}

test("Independent cars accelerate, steer, brake and reverse on a shared road", async () => {
  const memory = new Memory();
  const other = { ...car, id: 3, position: [10, 0.95, 0] as const };
  const world = await createPhysics({
    memory,
    bodies: [floor, car, other],
    vehicles: [{ id: 2 }, { id: 3, drive: "rear", torque: 400 }],
  });
  try {
    assert.equal(world.inspect().vehicleCount, 2);
    world.step(60, [gas]);
    assert.ok(vehicle(world).speed > 3);
    assert.ok(Math.abs(vehicle(world, 3).speed) < 0.2);
    const sprint = world.step(230, [{ ...gas, id: 3 }]);
    const first = vehicle(world),
      second = vehicle(world, 3);
    assert.ok(first.speed > 22, JSON.stringify(first));
    assert.ok(first.rpm > 1000 && first.gear >= 1 && first.speed > second.speed);
    assert.equal(first.grounded, 4);
    assert.equal(first.wheels.length, 4);
    assert.ok(first.wheels[0].position[0] > 0 && first.wheels[1].position[0] < 0);
    assert.ok(first.wheels[0].position[2] > 0 && first.wheels[2].position[2] < 0);
    assert.ok(Math.abs(first.wheels[0].angularVelocity) > 10);
    assert.ok(Math.abs(sprint.transforms[7]) < 0.2);
    const turn = world.step(65, [{ ...gas, steer: 0.45 }]);
    assert.ok(turn.transforms[7] < -1);
    assert.ok(turn.transforms[8] > 0.5 && turn.transforms[8] < 1.2);
    assert.ok(vehicle(world).grounded >= 3);
    const fastest = vehicle(world, 3).speed;
    world.step(240, [{ ...gas, throttle: 0, brake: 1 }]);
    assert.ok(Math.abs(vehicle(world).speed) < 1);
    assert.ok(vehicle(world, 3).speed > fastest);
    world.step(100, [{ ...gas, throttle: -1 }]);
    assert.ok(vehicle(world).speed < -2);
  } finally {
    world.dispose();
  }
  assert.equal(memory.status().count, 0);
});

test("Checkpoint recovery optionally redirects momentum and resets wheel spin and stale controls", async () => {
  const world = await createPhysics({ bodies: [floor, car], vehicles: [{ id: 2 }] });
  try {
    world.step(120, [gas]);
    const before = vehicle(world).speed;
    const checkpoint = {
      type: "teleport",
      id: 2,
      position: [20, 0.95, 20],
      rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2],
    } as const;
    const resumed = world.step(1, [{ ...checkpoint, preserveSpeed: true }]);
    const live = vehicle(world);
    assert.ok(Math.abs(live.speed - before) < 0.5);
    assert.ok(live.velocity[0] > before - 0.5 && Math.abs(live.velocity[2]) < 0.25);
    assert.ok(resumed.transforms[7] > 20);
    world.step(0, [checkpoint]);
    assert.equal(vehicle(world).speed, 0);
    assert.ok(vehicle(world).wheels.every((w) => w.angularVelocity === 0));
    world.step(120);
    assert.ok(Math.abs(vehicle(world).speed) < 0.1);
    assert.throws(() => world.step(1, [gas, { ...gas, brake: 3 }]));
    world.step(20);
    assert.ok(Math.abs(vehicle(world).speed) < 0.1);
  } finally {
    world.dispose();
  }
});

test("Unsafe wheel settings, invalid chassis and duplicate vehicle bindings fail before WASM creation", async () => {
  const memory = new Memory();
  for (const config of [
    { id: 1 },
    { id: 8 },
    { id: 2, suspension: [1, 0.2] },
    { id: 2, wheelBase: -1 },
    { id: 2, grip: Infinity },
    { id: 2, torque: NaN },
    { id: 2, steer: 2 },
    { id: 2, drive: "bad" },
  ]) {
    await assert.rejects(
      createPhysics({ memory, bodies: [floor, car], vehicles: [config as VehicleOptions] }),
    );
  }
  await assert.rejects(
    createPhysics({ memory, bodies: [floor, car], vehicles: [{ id: 2 }, { id: 2 }] }),
  );
  await assert.rejects(
    createPhysics({ memory, bodies: [{ ...car, sensor: true }], vehicles: [{ id: 2 }] }),
  );
  assert.equal(memory.status().count, 0);
});

test("Steering at highway speed keeps tire contact and suspension stable on indexed terrain", async () => {
  const positions = new Float32Array([-1000, 0, -10, -1000, 0, 1000, 1000, 0, 1000, 1000, 0, -10]);
  const road = {
    ...floor,
    position: [0, 0, 0] as const,
    shape: { type: "mesh" as const, positions, indices: new Uint32Array([0, 1, 2, 0, 2, 3]) },
  };
  const world = await createPhysics({ bodies: [road, car], vehicles: [{ id: 2 }] });
  try {
    world.step(600, [gas]);
    assert.ok(vehicle(world).speed > 32);
    for (let i = 0; i < 240; i++) {
      const frame = world.step(1, [{ ...gas, steer: i < 180 ? 1 : -1 }]);
      assert.ok(frame.transforms[8] > 0.8 && frame.transforms[8] < 1.2);
      assert.equal(frame.vehicles?.[0].grounded, 4);
    }
    const end = world.step(0);
    assert.ok(end.transforms[7] < -35);
    assert.ok(vehicle(world).speed > 32);
  } finally {
    world.dispose();
  }
});

test("Body contacts report a high-speed barrier collision and wheel memory stays bounded", async () => {
  const barrier = {
    ...floor,
    id: 4,
    position: [0, 1, 60] as const,
    shape: { type: "box" as const, halfExtents: [12, 1, 0.1] as const },
  };
  const world = await createPhysics({
    bodies: [floor, car, barrier],
    vehicles: [{ id: 2, wheelCast: "ray" }],
    watchContacts: [[2, 4]],
  });
  try {
    const frame = world.step(360, [gas]);
    assert.ok(frame.contacts.some((c) => c.type === "begin" && c.a === 2 && c.b === 4));
    assert.ok(frame.transforms[9] < 60);
    const repeat = () => {
      for (let i = 0; i < 240; i++) world.step(1);
      return world.inspect().freeBytes;
    };
    repeat();
    assert.ok(Math.abs(repeat() - repeat()) < 1024);
  } finally {
    world.dispose();
  }
});
