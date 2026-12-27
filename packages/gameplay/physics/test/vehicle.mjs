import assert from "node:assert/strict";

async function simulate(threads) {
  const { createPhysicsWorker } = await import("/physics.js");
  const { Memory } = await import("/resources.js");
  const memory = new Memory();
  const road = {
    motion: "static",
    position: [0, 0, 0],
    id: 3,
    friction: 1.2,
    shape: {
      type: "mesh",
      positions: new Float32Array([-80, 0, -30, -80, 0, 500, 80, 0, 500, 80, 0, -30]),
      indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
    },
  };
  const car = {
    id: 1,
    motion: "dynamic",
    position: [0, 1, 0],
    mass: 1200,
    continuous: true,
    shape: { type: "box", halfExtents: [0.86, 0.25, 1.95] },
  };
  const second = { ...car, id: 2, position: [8, 1, 0] };
  const world = await createPhysicsWorker("/physics-worker.js", {
    threads,
    memory,
    bodies: [car, second, road],
    vehicles: [{ id: 1 }, { id: 2, drive: "rear", wheelCast: "cylinder" }],
  });
  const baseline = memory.status().ram.pinned;
  const info = await world.inspect();
  const gas = { type: "drive", id: 1, throttle: 1, steer: 0 };
  try {
    const pending = world.step(360, [gas, { ...gas, id: 2, throttle: 0.6 }]);
    const peak = memory.status().ram.pinned;
    const a = await pending;
    const b = await world.step(60, [{ ...gas, steer: 0.65 }]);
    const c = await world.step(1, [
      { type: "teleport", id: 1, position: [0, 1, 0], preserveSpeed: true },
    ]);
    const d = await world.step(120, [{ type: "teleport", id: 1, position: [0, 1, 0] }]);
    const after = memory.status().ram.pinned;
    await world.dispose();
    return {
      info,
      baseline,
      peak,
      after,
      first: a.vehicles[0],
      second: a.vehicles[1],
      b: b.vehicles[0],
      x: b.transforms[0],
      preserved: c.vehicles[0].speed,
      reset: d.vehicles[0].speed,
      left: memory.status().count,
    };
  } finally {
    await world.dispose();
  }
}

export async function verifyVehicle(page, threads) {
  const r = await page.evaluate(simulate, threads);
  assert.equal(r.info.vehicleCount, 2);
  assert.equal(r.baseline, r.info.memoryBytes + r.info.estimatedJsBytes);
  assert.equal(r.after, r.baseline);
  assert.equal(r.peak, r.baseline + r.info.snapshotBytes);
  assert.equal(r.left, 0);
  assert.ok(r.first.speed > 22 && r.second.speed > 5);
  assert.ok(r.x < -1);
  assert.ok(Math.abs(r.preserved - r.b.speed) < 0.5);
  assert.ok(Math.abs(r.reset) < 0.2);
  assert.equal(r.first.grounded, 4);
  assert.equal(r.second.grounded, 4);
  for (const wheel of r.first.wheels) assert.ok(Math.abs(Math.hypot(...wheel.rotation) - 1) < 1e-4);
}
