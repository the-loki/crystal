import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { surface } from "@crystal/geometry";
import { BudgetError, Memory } from "@crystal/resources";
import type { MeshManifest, MeshRange } from "@crystal/streaming";
import { compileMesh } from "@crystal/streaming/compiler";
import { ClusterCache } from "../src/virtual/residency.ts";

const pageSize = 156;

function fixture(count = 7, large: number[] = []) {
  let cursor = 0;
  const memory = new Memory();
  const reads: number[] = [];
  const uploads: number[] = [];
  const manifest: MeshManifest = {
    version: 1,
    tangents: false,
    vertexAlpha: false,
    pages: Array.from({ length: count }, (_, id) => {
      const first = id * 2 + 1;
      const children = first < count ? [first, first + 1] : [];
      const offset = cursor;
      const bytes = large.includes(id) ? pageSize * 2 : pageSize;
      cursor += bytes;
      return {
        id,
        offset,
        bytes,
        vertices: 3,
        triangles: (bytes - 144) / 12,
        children,
        error: children.length ? count - id : 0,
        min: [0, 0, 0],
        max: [count, 1, 1],
      };
    }),
  };
  const read = async ({ id, offset, bytes }: MeshRange, signal: AbortSignal) => {
    signal.throwIfAborted();
    assert.equal(offset, manifest.pages[id].offset);
    assert.ok(memory.status().ram.used >= bytes);
    reads.push(id);
    const data = new Uint8Array(bytes);
    new Float32Array(data.buffer)[0] = id;
    new Uint32Array(data.buffer, 144).set([0, 1, 2]);
    return data;
  };
  const upload = (offset: number, data: Uint8Array<ArrayBuffer>) => {
    assert.equal(offset % 4, 0);
    uploads.push(new Float32Array(data.buffer, data.byteOffset)[0]);
  };
  const request = (...scores: number[]) => {
    const priorities = new Uint32Array(count);
    priorities.set(scores);
    return priorities;
  };
  return {
    manifest,
    read,
    reads,
    uploads,
    request,
    options: { bytes: count * pageSize, memory, upload },
    memory,
  };
}

test("Only a validated root is visible on open and all cache RAM retires on destroy", async () => {
  const { manifest, read, reads, uploads, options, memory } = fixture();
  for (const bytes of [0, pageSize - 4, pageSize + 1, 2 ** 31 + 4])
    await assert.rejects(ClusterCache.open(manifest, read, { ...options, bytes }), RangeError);
  await assert.rejects(ClusterCache.open(manifest, read, { ...options, maxLoads: 0 }), RangeError);
  await assert.rejects(
    ClusterCache.open(manifest, read, { ...options, signal: AbortSignal.abort() }),
    { name: "AbortError" },
  );
  await assert.rejects(
    ClusterCache.open(manifest, read, { ...options, memory: new Memory({ ram: 1 }) }),
    BudgetError,
  );
  assert.deepEqual(reads, []);
  const cache = await ClusterCache.open(manifest, read, options);
  assert.deepEqual(reads, [0]);
  assert.deepEqual(uploads, [0]);
  assert.deepEqual([...cache.locations], [0, -1, -1, -1, -1, -1, -1]);
  assert.equal(cache.stats().residentBytes, pageSize);
  assert.equal(cache.stats().ramBytes, memory.status().ram.used);
  assert.equal(memory.status().vram.used, 0);
  assert.throws(() => cache.feed(new Uint32Array(4)), RangeError);
  cache.destroy();
  cache.destroy();
  assert.equal(memory.status().count, 0);
  assert.throws(() => cache.feed(new Uint32Array(7)), /destroy/i);
});

function delayed() {
  let resolve = () => {};
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

test("A sibling pair publishes only after both ranges arrive and descendants wait for it", async () => {
  const { manifest, read, reads, options, request, memory } = fixture();
  const gate = delayed();
  const cache = await ClusterCache.open(
    manifest,
    async (range, signal) => {
      const data = await read(range, signal);
      if (range.id === 2) await gate.promise;
      return data;
    },
    { ...options, maxLoads: 2 },
  );
  const version = cache.version;
  const scores = request(5000, 3200, 2800);
  cache.feed(scores);
  scores.fill(0);
  await setImmediate();
  assert.equal(cache.version, version);
  assert.deepEqual(reads, [0, 1, 2]);
  assert.deepEqual([...cache.locations], [0, -1, -1, -1, -1, -1, -1]);
  assert.equal(cache.stats().pending, 1);
  assert.ok(memory.status().ram.used >= pageSize * 2);
  gate.resolve();
  await cache.idle();
  assert.equal(new Set(cache.locations).size, 7);
  assert.ok(
    cache.locations.every(
      (offset) => offset >= 0 && offset % 4 === 0 && offset + pageSize <= options.bytes,
    ),
  );
  assert.equal(cache.stats().resident, 7);
  assert.equal(cache.stats().residentBytes, pageSize * 7);
  assert.ok(cache.version > version);
  const settled = cache.version;
  cache.feed(request(5000, 3200, 2800));
  await cache.idle();
  assert.equal(cache.version, settled);
  assert.equal(reads.length, 7);
  cache.destroy();
  assert.equal(memory.status().count, 0);
});

test("Superseded reads count against concurrency and RAM until late readers finish", async () => {
  const { manifest, read, reads, uploads, options, request, memory } = fixture();
  const gate = delayed();
  let block = true;
  const signals: AbortSignal[] = [];
  const cache = await ClusterCache.open(
    manifest,
    async (range, signal) => {
      const data = await read(range, signal);
      if (range.id && block) {
        signals.push(signal);
        await gate.promise;
      }
      return data;
    },
    { ...options, maxLoads: 1 },
  );
  const initial = cache.stats().ramBytes;
  cache.feed(request(7));
  await setImmediate();
  cache.feed(request());
  assert.equal(signals[0].aborted, true);
  assert.equal(memory.status().ram.pending, 2 * pageSize);
  assert.equal(cache.stats().canceling, 1);
  assert.equal(cache.stats().reservedBytes, pageSize);
  cache.feed(request(8));
  await setImmediate();
  assert.deepEqual(reads, [0, 1]);
  block = false;
  gate.resolve();
  await cache.idle();
  assert.deepEqual(reads, [0, 1, 1, 2]);
  assert.deepEqual(uploads, [0, 1, 2]);
  assert.equal(cache.stats().ramBytes, initial);
  assert.equal(memory.status().ram.used, initial);
  cache.destroy();
});

test("Destroy during a sibling load cannot publish a late pair or leak RAM", async () => {
  const { manifest, read, uploads, options, memory, request } = fixture();
  const gate = delayed();
  const cache = await ClusterCache.open(
    manifest,
    async (page, signal) => {
      const data = await read(page, signal);
      if (page.id) await gate.promise;
      return data;
    },
    options,
  );
  cache.feed(request(50, 30, 30));
  await setImmediate();
  cache.destroy();
  assert.equal(cache.stats().reservedBytes, 0);
  assert.equal(cache.stats().resident, 0);
  assert.ok(memory.status().ram.pending > 0);
  gate.resolve();
  await cache.idle();
  assert.deepEqual(uploads, [0]);
  assert.ok(cache.locations.every((x) => x === -1));
  assert.equal(memory.status().count, 0);
  assert.equal(cache.stats().ramBytes, 0);
});

test("Close priorities retain a sibling pair until a materially finer view wins", async () => {
  const { manifest, read, reads, options, request } = fixture();
  const cache = await ClusterCache.open(manifest, read, { ...options, bytes: 5 * pageSize });
  cache.feed(request(500, 200, 190));
  await cache.idle();
  assert.deepEqual(reads, [0, 1, 2, 3, 4]);
  const version = cache.version;
  assert.equal(cache.stats().budgetLimited, 1);
  cache.feed(request(500, 200, 220));
  await cache.idle();
  assert.equal(cache.version, version);
  cache.feed(request(500, 200, 240));
  await cache.idle();
  assert.deepEqual(reads, [0, 1, 2, 3, 4, 5, 6]);
  assert.equal(cache.stats().released, 2);
  assert.deepEqual(
    [...cache.locations].map((x) => x >= 0),
    [true, true, true, false, false, true, true],
  );
  cache.destroy();
});

test("admitted siblings read in storage order even when demand alternates across the model", async () => {
  const { manifest, read, reads, options, request } = fixture(15);
  const cache = await ClusterCache.open(manifest, read, { ...options, maxLoads: 1 });
  cache.feed(request(1000, 400, 500, 100, 70, 120, 130));
  await cache.idle();
  assert.deepEqual(
    reads,
    manifest.pages.map((page) => page.id),
  );
  cache.destroy();
});

test("Cold pairs survive camera turns, pressure chooses least recent leaves, trim keeps ancestors", async () => {
  const { manifest, read, reads, options, request } = fixture(15);
  const cache = await ClusterCache.open(manifest, read, { ...options, bytes: 11 * pageSize });
  const move = async (...scores: number[]) => {
    cache.feed(request(200, 100, 100, ...scores));
    await cache.idle();
  };
  await move(80);
  await move(0, 80);
  await move(80);
  assert.equal(reads.length, 11);
  assert.equal(cache.stats().idleBytes, 2 * pageSize);
  await move(0, 0, 90);
  assert.ok(cache.locations[7] >= 0);
  assert.equal(cache.locations[9], -1);
  assert.ok(cache.locations[11] >= 0);
  cache.trim();
  assert.equal(cache.locations[7], -1);
  assert.equal(cache.stats().resident, 9);
  cache.feed(request());
  assert.equal(cache.stats().resident, 9);
  cache.trim();
  assert.equal(cache.stats().resident, 1);
  assert.equal(cache.stats().reservedBytes, pageSize);
  cache.destroy();
});

test("Two cold adjacent blocks coalesce for a larger pair without displacing a live parent", async () => {
  const { manifest, read, options, request } = fixture(15, [11, 12]);
  const cache = await ClusterCache.open(manifest, read, { ...options, bytes: 11 * pageSize });
  cache.feed(request(200, 100, 100, 90, 80));
  await cache.idle();
  const retained = cache.locations.slice(0, 7);
  cache.feed(request(200, 100, 100, 0, 0, 90));
  await cache.idle();
  assert.deepEqual(cache.locations.slice(0, 7), retained);
  assert.equal(cache.locations[11], 7 * pageSize);
  assert.equal(cache.locations[12], 9 * pageSize);
  assert.equal(cache.stats().residentBytes, 11 * pageSize);
  cache.destroy();
});

test("A corrupt sibling blocks both until retry and an upload failure never exposes half a pair", async () => {
  const { manifest, read, reads, uploads, options, request, memory } = fixture();
  let corrupt = true,
    failUpload = true;
  const cache = await ClusterCache.open(
    manifest,
    async (range, signal) => {
      const data = await read(range, signal);
      if (range.id === 2 && corrupt) new Uint32Array(data.buffer, 144)[0] = 3;
      return data;
    },
    {
      ...options,
      upload(offset, data) {
        options.upload(offset, data);
        if (failUpload && uploads.at(-1) === 2) throw Error("Upload failed");
      },
    },
  );
  const root = cache.version;
  cache.feed(request(500));
  await cache.idle();
  assert.match(cache.stats().failed[0], /indices/);
  assert.deepEqual(uploads, [0]);
  cache.feed(request(500));
  await cache.idle();
  assert.deepEqual(reads, [0, 1, 2]);
  corrupt = false;
  cache.retry();
  await cache.idle();
  assert.match(cache.stats().failed[0], /Upload failed/);
  assert.equal(cache.version, root);
  assert.equal(cache.stats().reservedBytes, pageSize);
  assert.deepEqual([...cache.locations.slice(1, 3)], [-1, -1]);
  failUpload = false;
  cache.retry();
  await cache.idle();
  assert.deepEqual(cache.stats().failed, {});
  assert.deepEqual([...cache.locations.slice(1, 3)], [pageSize, pageSize * 2]);
  cache.destroy();
  assert.equal(memory.status().count, 0);
});

test("Under one pair of RAM, a canceled task hands its charge to the next request", async () => {
  const { manifest, read, reads, options, request, memory } = fixture();
  const gate = delayed();
  const cache = await ClusterCache.open(
    manifest,
    async (range, signal) => {
      const data = await read(range, signal);
      if (range.id === 1) await gate.promise;
      return data;
    },
    { ...options, maxLoads: 2 },
  );
  const { used, limit } = memory.status().ram;
  const external = memory.reserve("Other modules", { ram: limit - used - pageSize * 2 });
  cache.feed(request(500));
  await setImmediate();
  cache.feed(request());
  cache.feed(request(500, 200, 200));
  gate.resolve();
  await cache.idle();
  assert.equal(cache.stats().resident, 7);
  assert.equal(reads.length, 9);
  external.release();
  cache.destroy();
  assert.equal(memory.status().count, 0);
});

test("Two separated free spans fit siblings without moving a live page between them", async () => {
  const { manifest, read, options, request } = fixture(15, [13, 14]);
  const cache = await ClusterCache.open(manifest, read, { ...options, bytes: 13 * pageSize });
  cache.feed(request(500, 400, 400, 330, 320, 310));
  await cache.idle();
  const middle = cache.locations[9];
  cache.feed(request(500, 400, 400, 0, 200, 0, 210));
  await cache.idle();
  assert.equal(cache.locations[9], middle);
  assert.deepEqual(
    [cache.locations[13], cache.locations[14]].sort((a, b) => a - b),
    [7 * pageSize, 11 * pageSize],
  );
  assert.equal(cache.stats().residentBytes, 13 * pageSize);
  cache.destroy();
});

test("A stale child priority cannot leave orphan pages through a trim", async () => {
  const { manifest, read, options, request } = fixture();
  const cache = await ClusterCache.open(manifest, read, options);
  cache.feed(request(50, 40, 30));
  await cache.idle();
  cache.feed(request(0, 40, 30));
  cache.trim();
  assert.equal(cache.stats().resident, 1);
  cache.destroy();
});

test("A temporary RAM denial can recover without any change in feedback", async () => {
  const { memory, manifest, read, reads, options, request } = fixture();
  const cache = await ClusterCache.open(manifest, read, options);
  const { limit, used } = memory.status().ram;
  const busy = memory.reserve("Other systems", { ram: limit - used });
  cache.feed(request(50));
  await cache.idle();
  assert.deepEqual(reads, [0]);
  assert.equal(cache.stats().budgetLimited, 1);
  busy.release();
  cache.feed(request(50));
  await cache.idle();
  assert.equal(cache.stats().resident, 3);
  cache.destroy();
  assert.equal(memory.status().count, 0);
});

test("Compiled pages with vertex alpha survive shared range reads and bounded concurrent transfer", async () => {
  const shape = surface(14, 14, (u, v) => [u, Math.sin(u * 11) * 0.1, v]);
  const vertexAlpha = new Float32Array(shape.vertices.length / 12).fill(0.25);
  const { manifest, pages } = compileMesh({ ...shape, vertexAlpha }, { leafTriangles: 64 });
  const bytes = pages.reduce((size, p) => size + p.byteLength, 0);
  const archive = new Uint8Array(new SharedArrayBuffer(bytes));
  const gpu = new Uint8Array(bytes);
  for (const page of manifest.pages) archive.set(new Uint8Array(pages[page.id]), page.offset);
  const memory = new Memory();
  let concurrent = 0,
    peak = 0;
  const cache = await ClusterCache.open(
    manifest,
    async ({ offset, bytes }, signal) => {
      concurrent++;
      peak = Math.max(peak, concurrent);
      await setImmediate();
      concurrent--;
      signal.throwIfAborted();
      return archive.subarray(offset, offset + bytes);
    },
    {
      bytes,
      memory,
      maxLoads: 3,
      upload: (offset, data) => {
        assert.ok(data.buffer instanceof ArrayBuffer);
        gpu.set(data, offset);
      },
    },
  );
  cache.feed(new Uint32Array(manifest.pages.length).fill(4096));
  await cache.idle();
  assert.equal(cache.stats().resident, manifest.pages.length);
  assert.equal(peak, 3);
  for (const page of manifest.pages) {
    const offset = cache.locations[page.id];
    assert.deepEqual(gpu.slice(offset, offset + page.bytes), new Uint8Array(pages[page.id]));
  }
  cache.destroy();
  assert.equal(memory.status().count, 0);
});

test("Corrupt and canceled opens never publish a root or leave reservations", async () => {
  const { manifest, options, read, uploads, memory } = fixture();
  await assert.rejects(
    ClusterCache.open(manifest, async () => new Uint8Array(4), options),
    /payload/,
  );
  const controller = new AbortController();
  const opening = ClusterCache.open(
    manifest,
    async (range, signal) => {
      const data = await read(range, signal);
      await setImmediate();
      return data;
    },
    { ...options, signal: controller.signal },
  );
  controller.abort();
  assert.ok(memory.status().ram.used > 0);
  await assert.rejects(opening, { name: "AbortError" });
  assert.deepEqual(uploads, []);
  assert.equal(memory.status().count, 0);
});

test("Immediate disposal invalidates the plan even before the first child callback", async () => {
  const { manifest, read, reads, options, request, memory } = fixture();
  const cache = await ClusterCache.open(manifest, read, { ...options, bytes: pageSize * 3 });
  cache.feed(request(100, 50, 50));
  const locations = cache.locations;
  cache.destroy();
  await cache.idle();
  assert.deepEqual(reads, [0]);
  assert.ok(locations.every((offset) => offset === -1));
  assert.equal(cache.stats().budgetLimited, 0);
  assert.equal(cache.stats().loading, 0);
  assert.equal(memory.status().count, 0);
});
