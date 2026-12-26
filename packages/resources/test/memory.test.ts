import assert from "node:assert/strict";
import test from "node:test";
import { BudgetError, Memory } from "../src/index.ts";

test("a local cache can discard one idle asset without dropping live work or its peers", async () => {
  const memory = new Memory();
  let serial = 0;
  const first = memory.asset({ label: "block", ram: 40, create: () => ++serial });
  const second = memory.asset({ label: "index", ram: 8, create: () => 0 });
  second.acquire().release();
  assert.equal(first.evict(), false);
  const held = first.acquire();
  assert.equal(first.evict(), false);
  const { promise, resolve } = fence();
  held.release(promise);
  assert.equal(first.evict(), false);
  resolve();
  await promise;
  assert.equal(first.evict(), true);
  assert.equal(first.evict(), false);
  assert.equal(memory.status().ram.idle, 8);
  assert.equal(memory.status().evicted.manual, 1);
  const restored = first.acquire();
  assert.equal(restored.value, 2);
  restored.release();
  memory.close();
});

test("an in-flight reservation counts against the hard limits until work settles", async () => {
  const memory = new Memory({ ram: 64, vram: 100 });
  const ticket = memory.reserve("previous depth", { vram: 80 });
  const { promise, resolve } = fence();
  ticket.release(promise);
  ticket.release();
  assert.equal(memory.status().vram.pending, 80);
  assert.throws(() => memory.reserve("next depth", { vram: 30 }), BudgetError);
  assert.deepEqual(memory.status().ram.used, 0);
  resolve();
  await promise;
  const fresh = memory.reserve("next depth", { vram: 30, ram: 32 });
  assert.equal(memory.status().vram.used, 30);
  assert.equal(memory.status().vram.peak, 80);
  assert.throws(() => memory.reserve("overflow", { ram: 33 }), BudgetError);
  fresh.release();
  assert.equal(memory.status().ram.used, 0);
  assert.equal(memory.status().vram.used, 0);
});

test("cache evicts by last release only in the pressured tier, pinning shared assets", () => {
  const memory = new Memory({ ram: 12, vram: 20, idleFrames: 3 });
  const removed: string[] = [];
  let generation = 0;
  const make = (label: string, ram: number, vram: number) =>
    memory.asset({
      label,
      ram,
      vram,
      create: () => ++generation,
      dispose: () => {
        removed.push(label);
      },
    });
  const gpu = make("tiles", 0, 20),
    atlas = make("atlas", 5, 0),
    audio = make("audio", 5, 0);
  gpu.acquire().release();
  const a = atlas.acquire(),
    b = atlas.acquire();
  assert.equal(a.value, b.value);
  audio.acquire().release();
  a.release();
  memory.reserve("fresh", { ram: 4 }).release();
  assert.deepEqual(removed, ["audio"]);
  assert.equal(memory.status().ram.pinned, 5);
  b.release();
  assert.throws(() => a.value, /released/);
  memory.advance();
  const q = atlas.acquire();
  assert.equal(q.value, 2);
  q.release();
  memory.advance();
  memory.advance();
  assert.deepEqual(removed, ["audio", "tiles"]);
  assert.equal(memory.status().ram.idle, 5);
  memory.advance();
  assert.deepEqual(removed, ["audio", "tiles", "atlas"]);
  const newValue = atlas.acquire();
  assert.equal(newValue.value, 4);
  b.release();
  memory.trim();
  assert.equal(newValue.value, 4);
  assert.equal(memory.status().evicted.pressure, 1);
  assert.equal(memory.status().evicted.age, 2);
});

test("a failed create and an oversized request leave no orphaned charges or needless evictions", () => {
  const memory = new Memory({ ram: 6 });
  const slot = memory.asset({ label: "keep", ram: 4, create: () => 1 });
  slot.acquire().release();
  assert.throws(() => memory.reserve("huge", { ram: 7 }), BudgetError);
  assert.throws(
    () =>
      memory
        .asset({
          label: "bad",
          ram: 2,
          create() {
            throw Error("decode failed");
          },
        })
        .acquire(),
    /decode failed/,
  );
  assert.equal(memory.status().ram.idle, 4);
  assert.equal(memory.status().ram.used, 4);
  assert.equal(memory.list().items[0]?.label, "keep");
});

test("manual trim protects a resource until every user's fence succeeds or fails", async () => {
  const memory = new Memory({ vram: 10 });
  let dead = 0;
  const texture = memory.asset({
    label: "cache",
    vram: 10,
    create: () => true,
    dispose: () => {
      dead++;
    },
  });
  const a = texture.acquire(),
    b = texture.acquire();
  const barrier = fence();
  a.release(barrier.promise);
  b.release(Promise.resolve());
  await Promise.resolve();
  assert.equal(memory.trim().vram.pending, 10);
  assert.equal(dead, 0);
  barrier.reject(Error("device lost"));
  await Promise.resolve();
  assert.equal(memory.trim().vram.used, 0);
  assert.equal(dead, 1);
});

function fence() {
  let resolve!: () => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<void>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { promise, resolve, reject };
}

test("Lightweight usage snapshots include pending work and keep earlier peaks after release", async () => {
  const memory = new Memory();
  const art = memory.reserve("Artwork", { ram: 5, vram: 12 });
  const cache = memory.reserve("Cache", { ram: 20 });
  const { promise, resolve } = fence();
  art.release(promise);
  const first = memory.usage();
  assert.deepEqual(first, { ram: { used: 25, peak: 25 }, vram: { used: 12, peak: 12 } });
  cache.release();
  resolve();
  await promise;
  assert.deepEqual(memory.usage(), { ram: { used: 0, peak: 25 }, vram: { used: 0, peak: 12 } });
  assert.equal(first.ram.used, 25);
});
