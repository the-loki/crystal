import assert from "node:assert/strict";

async function terrain(threads) {
  const { createPhysicsWorker } = await import("/physics.js");
  const { Memory } = await import("/resources.js");
  const memory = new Memory();
  const shape = {
    type: "mesh",
    positions: new Float32Array([-8, 0, -8, -8, 0, 8, 8, 0, 8, 8, 0, -8]),
    indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
  };
  const ground = { shape, id: 1, position: [0, 0, 0] };
  const ball = {
    id: 2,
    motion: "dynamic",
    position: [0, 3, 0],
    shape: { type: "sphere", radius: 0.5 },
  };
  const opening = createPhysicsWorker("/physics-worker.js", {
    threads,
    memory,
    bodies: [{ ...ground, motion: "static" }, ball],
  });
  const during = memory.status().ram.pinned;
  const solver = await opening;
  const initial = memory.status().ram.pinned;
  try {
    const { transforms } = await solver.step(120);
    const down = { origin: [0, 4, 0], direction: [0, -6, 0] };
    const hits = await solver.raycasts([
      down,
      { ...down, exclude: 2 },
      { ...down, origin: [9, 0, 0] },
    ]);
    const extra = { ...ground, id: 3, position: [0, 2, 0] };
    const pending = solver.updateStatics({ add: [extra] });
    const peak = memory.status().ram.pinned;
    shape.positions.fill(0);
    await pending;
    const after = await solver.raycast(down.origin, down.direction, { exclude: 2 });
    await solver.updateStatics({ remove: [3] });
    await solver.dispose();
    return {
      during,
      initial,
      peak,
      bytes: shape.positions.byteLength + shape.indices.byteLength,
      ids: hits.map((hit) => hit?.id ?? 0),
      height: transforms[8],
      after: after.id,
      remaining: memory.status().count,
    };
  } finally {
    await solver.dispose();
  }
}

export async function verifyTerrain(page, threads) {
  const s = await page.evaluate(terrain, threads);
  assert.equal(s.bytes, 72);
  assert.equal(s.during, s.initial + s.bytes);
  assert.equal(s.peak, s.initial + 512 + s.bytes);
  assert.deepEqual(s.ids, [2, 1, 0]);
  assert.ok(Math.abs(s.height - 0.5) < 0.03);
  assert.equal(s.after, 3);
  assert.equal(s.remaining, 0);
}
