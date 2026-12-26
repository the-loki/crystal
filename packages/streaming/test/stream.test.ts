import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { BudgetError, Memory } from "@crystal/resources";
import { createTerrain, GeometryStream, terrainSource } from "@crystal/streaming";

const near = { position: [-1, 2, -1], height: 720, fovY: Math.PI / 3, errorPixels: 3 } as const;
const far = { ...near, position: [0, 1000, 0] } as const;
function flat(maxDepth = 1) {
  return terrainSource({
    center: [0, 0],
    size: 8,
    segments: 2,
    maxDepth,
    height: () => 0,
    rootError: 1,
  });
}
function factory() {
  const destroyed: number[] = [];
  let count = 0;
  return {
    destroyed,
    createMesh() {
      const id = ++count;
      return {
        destroy: () => {
          destroyed.push(id);
        },
      };
    },
  };
}

test("The coarse mesh covers delayed child pages until the whole group arrives", async () => {
  const renderer = factory();
  const source = flat();
  const receive = new Map<string, () => void>();
  const stream = new GeometryStream(
    renderer,
    {
      ...source,
      load: (page) => new Promise((resolve) => receive.set(page.id, () => resolve(source.initial))),
    },
    { maxLoads: 4, maxBytes: 5 * source.root.bytes },
  );
  const coarse = stream.update(near);
  assert.equal(coarse.length, 1);
  assert.equal(receive.size, 4);
  const send = [...receive.values()];
  for (const i of [2, 0, 3]) send[i]();
  await setImmediate();
  assert.equal(stream.update(near)[0], coarse[0]);
  assert.equal(stream.stats().resident, 4);
  send[1]();
  await setImmediate();
  assert.equal(stream.update(near).length, 4);
  assert.deepEqual(stream.update(far), coarse);
  assert.equal(renderer.destroyed.length, 4);
  assert.equal(stream.stats().residentBytes, source.root.bytes);
  stream.destroy();
  stream.destroy();
  assert.equal(renderer.destroyed.length, 5);
  assert.throws(() => stream.update(near), /destroyed/);
});

test("The largest projected error gets a complete sibling group within the byte budget", async () => {
  const renderer = factory();
  const source = flat(2);
  const page = source.root.bytes;
  assert.throws(() => new GeometryStream(renderer, source, { maxBytes: page - 1 }), /budget/);
  const stream = new GeometryStream(renderer, source, { maxBytes: page * 9, maxLoads: 2 });
  stream.update(near);
  assert.equal(stream.stats().pending, 2);
  const west = await stream.settle({ ...near, position: [-3, 0, -3] });
  assert.equal(west.length, 7);
  assert.equal(stream.stats().residentBytes, 9 * page);
  assert.equal(stream.stats().budgetLimited, 3);
  assert.ok(stream.stats().selected.includes("2/0/0"));
  await stream.settle({ ...near, position: [3, 0, 3] });
  assert.ok(stream.stats().selected.includes("2/3/3"));
  assert.equal(renderer.destroyed.length, 4);
  assert.equal(stream.stats().residentBytes, 9 * page);
  assert.throws(() => stream.update({ ...near, fovY: 0 }), /view/);
  stream.destroy();
});

test("Failed and incorrectly sized child data keep the parent until an explicit retry", async () => {
  const source = flat();
  let attempts = 0;
  const stream = new GeometryStream(factory(), {
    ...source,
    async load(page, signal) {
      if (page.id === "1/0/0") {
        if (++attempts === 1) throw Error("missing file");
        if (attempts === 2) return { ...source.initial, indices: new Uint32Array(0) };
      }
      return source.load(page, signal);
    },
  });
  assert.equal((await stream.settle(near)).length, 1);
  assert.match(stream.stats().failed["1/0/0"], /missing file/);
  assert.equal((await stream.settle(near)).length, 1);
  assert.equal(attempts, 1);
  stream.retry();
  assert.equal((await stream.settle(near)).length, 1);
  assert.match(stream.stats().failed["1/0/0"], /size/);
  stream.retry();
  assert.equal((await stream.settle(near)).length, 4);
  assert.deepEqual(stream.stats().failed, {});
  stream.destroy();
});

test("A late response cannot supersede a newer view, even if the source ignores cancellation", async () => {
  const source = flat();
  let aborted = 0;
  const stream = new GeometryStream(factory(), {
    ...source,
    async load(_page, signal) {
      signal.addEventListener("abort", () => {
        aborted++;
      });
      await setImmediate();
      return source.initial;
    },
  });
  const loading = stream.settle(near);
  stream.update(far);
  await loading;
  assert.equal(aborted, 4);
  assert.equal(stream.stats().resident, 1);
  assert.equal(stream.stats().ready, 0);
  assert.deepEqual(stream.stats().selected, ["0/0/0"]);
  stream.destroy();
});

test("Changing load priority keeps the batch order stable for an unchanged page set", async () => {
  const stream = new GeometryStream(factory(), flat(2));
  await stream.settle({ ...near, position: [-3, 0, -3] });
  const west = stream.stats().selected;
  await stream.settle({ ...near, position: [3, 0, 3] });
  assert.deepEqual(stream.stats().selected, west);
  stream.destroy();
});

test("RAM covers pending and ready pages until upload, even when a loader ignores abort", async () => {
  const source = flat();
  const bytes = source.root.bytes;
  const memory = new Memory({ ram: 2 * bytes });
  const responses: (() => void)[] = [];
  const stream = new GeometryStream(
    factory(),
    {
      ...source,
      load: () => new Promise((resolve) => responses.push(() => resolve(source.initial))),
    },
    { memory },
  );
  assert.equal(memory.status().ram.used, 0);
  assert.equal(memory.status().ram.peak, bytes);
  stream.update(near);
  assert.equal(memory.status().ram.used, 2 * bytes);
  assert.equal(responses.length, 2);
  responses[0]();
  await setImmediate();
  assert.equal(stream.stats().ready, 1);
  assert.equal(memory.status().ram.used, 2 * bytes);
  stream.update(far);
  assert.equal(memory.status().ram.used, bytes);
  assert.equal(memory.status().ram.pending, bytes);
  stream.destroy();
  assert.equal(memory.status().ram.pending, bytes);
  responses[1]();
  await setImmediate();
  assert.equal(memory.status().count, 0);
});

test("Constrained page uploads serialize without charging mesh VRAM twice", async () => {
  const source = flat();
  const bytes = source.root.bytes;
  const memory = new Memory({ ram: bytes, vram: 0 });
  assert.throws(
    () => new GeometryStream(factory(), source, { memory: new Memory({ ram: bytes - 1 }) }),
    BudgetError,
  );
  const stream = new GeometryStream(factory(), source, { memory });
  const pressure = memory.reserve("Busy", { ram: bytes });
  assert.equal((await stream.settle(near)).length, 1);
  assert.ok(stream.stats().budgetLimited > 0);
  pressure.release();
  assert.equal((await stream.settle(near)).length, 4);
  assert.equal(memory.status().ram.peak, bytes);
  assert.equal(memory.status().vram.peak, 0);
  assert.equal(memory.status().count, 0);
  stream.destroy();
});

test("Terrain reserves the root payload before generating the first vertex", () => {
  const memory = new Memory({ ram: 128 });
  let vertices = 0;
  assert.throws(
    () =>
      createTerrain(factory(), {
        center: [0, 0],
        size: 128,
        memory,
        height: () => 0,
        color: () => {
          vertices++;
          return [1, 1, 1];
        },
      }),
    BudgetError,
  );
  assert.equal(vertices, 0);
  assert.equal(memory.status().count, 0);
});

test("Canceled requests occupy their loading slot until the loader really stops", async () => {
  const source = flat();
  const memory = new Memory();
  const finish: (() => void)[] = [];
  let started = 0;
  const stream = new GeometryStream(
    factory(),
    {
      ...source,
      async load(page, signal) {
        started++;
        if (started === 1) await new Promise<void>((resolve) => finish.push(resolve));
        return source.load(page, signal);
      },
    },
    { memory, maxLoads: 1 },
  );
  try {
    for (let i = 0; i < 64; i++) {
      stream.update(near);
      stream.update(far);
    }
    assert.equal(started, 1);
    assert.equal(memory.status().ram.pending, source.root.bytes);
    assert.equal((await stream.settle(far)).length, 1);
    const latest = stream.settle(near);
    finish[0]();
    assert.equal((await latest).length, 4);
    assert.equal(started, 5);
    assert.equal(memory.status().count, 0);
  } finally {
    for (const resolve of finish) resolve();
    stream.destroy();
  }
});
