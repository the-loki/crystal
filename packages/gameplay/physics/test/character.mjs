import assert from "node:assert/strict";

async function explore(threads) {
  const { createPhysicsWorker } = await import("/physics.js");
  const { Memory } = await import("/resources.js");
  const memory = new Memory();
  const road = {
    id: 3,
    motion: "static",
    position: [0, 0, 0],
    shape: {
      type: "mesh",
      positions: new Float32Array([-50, 0, -50, -50, 0, 50, 50, 0, 50, 50, 0, -50]),
      indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
    },
  };
  const car = {
    id: 2,
    motion: "dynamic",
    position: [0, 1, 10],
    mass: 1200,
    continuous: true,
    shape: { type: "box", halfExtents: [0.86, 0.25, 1.95] },
  };
  const solver = await createPhysicsWorker("/physics-worker.js", {
    memory,
    threads,
    bodies: [road, car],
    vehicles: [{ id: 2 }],
    characters: [{ id: 1, position: [0, 0, 0] }],
    watchContacts: [[1, 2]],
  });
  const baseline = memory.status().ram.pinned;
  const cmd = { type: "walk", id: 1, x: 0, z: 1 };
  try {
    const first = solver.step(25, [{ ...cmd, jump: true }]);
    const peak = memory.status().ram.pinned;
    const jumping = await first;
    const landing = await solver.step(75);
    const blocked = await solver.step(120);
    const z = blocked.transforms[16];
    const hit = await solver.raycast([0, 1, z], [0, 0, 3], { exclude: 1 });
    const reset = await solver.step(15, [{ type: "teleport", id: 1, position: [-4, 0, 0] }]);
    const info = await solver.inspect();
    const after = memory.status().ram.pinned;
    await solver.dispose();
    return {
      baseline,
      peak,
      after,
      left: memory.status().count,
      info,
      hit,
      z,
      foot: jumping.transforms[15],
      up: jumping.characters[0],
      landing: landing.characters[0],
      walker: blocked.characters[0],
      car: blocked.vehicles[0],
      contacts: blocked.contacts.concat(reset.contacts),
      x: reset.transforms[14],
      ground: reset.characters[0].ground,
    };
  } finally {
    await solver.dispose();
  }
}

export async function verifyCharacter(page, threads) {
  const r = await page.evaluate(explore, threads);
  assert.equal(r.info.characterCount, 1);
  assert.equal(r.info.vehicleCount, 1);
  assert.equal(r.info.bodyCount, 3);
  assert.equal(r.info.snapshotBytes, 3 * 32 + 256 + 1024);
  assert.equal(r.baseline, r.info.memoryBytes + r.info.estimatedJsBytes);
  assert.equal(r.peak, r.baseline + r.info.snapshotBytes);
  assert.equal(r.after, r.baseline);
  assert.equal(r.left, 0);
  assert.ok(!r.up.grounded && r.up.velocity[1] > 0 && r.foot > 1);
  assert.equal(r.landing.ground, 3);
  assert.ok(r.z > 7 && r.z < 8.5);
  assert.ok(r.car.speed > 0 && r.car.speed < 1);
  assert.ok(Math.abs(r.walker.velocity[2] - r.car.velocity[2]) < 0.1);
  assert.equal(r.hit?.id, 2);
  assert.equal(r.x, -4);
  assert.equal(r.ground, 3);
  assert.deepEqual(
    r.contacts.map((c) => c.type),
    ["begin", "end"],
  );
}
