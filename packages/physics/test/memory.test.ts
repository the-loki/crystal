import assert from "node:assert/strict";
import { test } from "node:test";
import { createPhysics, createPhysicsWorker } from "@crystal/physics";
import { BudgetError, Memory } from "@crystal/resources";

const wasm = 128 * 1024 ** 2;
const sphere = {
  id: 1,
  motion: "dynamic",
  position: [0, 4, 0],
  shape: { type: "sphere", radius: 1 },
} as const;

test("A tight budget rejects before importing WASM or constructing a browser Worker", async () => {
  const memory = new Memory({ ram: wasm - 1 });
  const opts = { bodies: [], memory, moduleUrl: "./unavailable.js" };
  await assert.rejects(createPhysics(opts), BudgetError);
  await assert.rejects(createPhysicsWorker("missing.js", opts), BudgetError);
  assert.equal(memory.status().count, 0);
  assert.equal(memory.status().denied, 2);
});

test("An error after reserving WASM releases both the heap and the JS allowance", async () => {
  const low = new Memory({ ram: wasm });
  await assert.rejects(createPhysics({ bodies: [], memory: low }), BudgetError);
  assert.equal(low.status().count, 0);
  const memory = new Memory();
  await assert.rejects(createPhysics({ bodies: [], memory, moduleUrl: "./missing.js" }), /missing/);
  assert.equal(memory.status().count, 0);
  await assert.rejects(
    createPhysics({ bodies: [sphere], memory, watchContacts: [[1, 2]] }),
    /contact/,
  );
  assert.equal(memory.status().count, 0);
  assert.ok(memory.status().ram.peak > wasm);
});

test("The WASM capacity stays pinned while snapshots only count during a step", async () => {
  const memory = new Memory();
  const world = await createPhysics({ bodies: [sphere], memory });
  try {
    const info = world.inspect();
    assert.equal(info.memoryBytes, wasm);
    assert.equal(info.initialMemoryBytes, wasm);
    assert.equal(info.snapshotBytes, 32);
    assert.ok(info.estimatedJsBytes > 0);
    const base = wasm + info.estimatedJsBytes;
    assert.equal(memory.trim().ram.pinned, base);
    assert.equal(memory.status().vram.used, 0);
    const frame = world.step(5);
    assert.equal(frame.ids.byteLength + frame.transforms.byteLength, 32);
    assert.equal(memory.status().ram.peak, base + 32);
    assert.equal(memory.status().ram.used, base);
    const pin = memory.reserve("Other application data", { ram: memory.status().ram.limit - base });
    assert.throws(() => world.step(), BudgetError);
    assert.equal(world.inspect().tick, 5);
    pin.release();
    assert.equal(world.step().tick, 6);
    assert.equal(frame.tick, 5);
  } finally {
    world.dispose();
    world.dispose();
  }
  assert.equal(memory.status().count, 0);
});

test("Aborts before startup, during import and after startup retire all reservations", async () => {
  const memory = new Memory();
  const stopped = AbortSignal.abort();
  await assert.rejects(createPhysics({ bodies: [], memory, signal: stopped }), {
    name: "AbortError",
  });
  assert.equal(memory.status().ram.peak, 0);
  const controller = new AbortController();
  const loading = createPhysics({ bodies: [], memory, signal: controller.signal });
  assert.ok(memory.status().ram.used >= wasm);
  controller.abort();
  await assert.rejects(loading, { name: "AbortError" });
  assert.equal(memory.status().count, 0);
  const lifetime = new AbortController();
  const world = await createPhysics({ bodies: [], memory, signal: lifetime.signal });
  lifetime.abort();
  assert.throws(() => world.step(), /disposed/);
  assert.equal(memory.status().count, 0);
});

test("A second solver cannot consume another solver's reservation", async () => {
  const memory = new Memory({ ram: 200 * 1024 ** 2 });
  const first = await createPhysics({ bodies: [], memory });
  const pinned = memory.status().ram.pinned;
  await assert.rejects(createPhysics({ bodies: [], memory }), BudgetError);
  assert.equal(memory.status().ram.pinned, pinned);
  first.dispose();
  const second = await createPhysics({ bodies: [], memory });
  assert.equal(memory.status().ram.pinned, pinned);
  second.dispose();
  assert.equal(memory.status().count, 0);
});

test("A solver that cannot fit keeps reusable application assets cached", async () => {
  const memory = new Memory({ ram: wasm });
  memory
    .asset({ label: "Terrain", ram: 1024, create: () => 0 })
    .acquire()
    .release();
  await assert.rejects(createPhysics({ bodies: [], memory }), BudgetError);
  assert.equal(memory.status().ram.idle, 1024);
  assert.equal(memory.status().evicted.pressure, 0);
  memory.close();
});
