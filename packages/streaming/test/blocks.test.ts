import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer, type ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { gunzipSync, gzipSync } from "node:zlib";
import { surface } from "@crystal/geometry";
import { BudgetError, Memory } from "@crystal/resources";
import { compileMesh } from "@crystal/streaming/compiler";
import { parseGLB } from "../../gltf/src/index.ts";
import { pack } from "../../gltf/test/fixture.ts";
import { openBlocks } from "../src/blocks.ts";

const command = fileURLToPath(new URL("../../../scripts/pack-geometry.mjs", import.meta.url));
const options = { leafTriangles: 64, metric: "surface" as const };
const hash = (data: Uint8Array) => createHash("sha256").update(data).digest("base64");

function source() {
  const { vertices, indices } = surface(16, 16, (u, v) => [u, Math.sin(11 * u) * 0.1, v]);
  const count = vertices.length / 12;
  const data = new Float32Array(count * 14);
  for (let i = 0; i < count; i++) {
    const n = i * 12;
    data.set([...vertices.subarray(n, n + 6), 0, 0, 1, -1, 1, 0.5, 1, i / count], 14 * i);
  }
  const attributes = { POSITION: 0, NORMAL: 1 };
  const extra = { ...attributes, TANGENT: 2, COLOR_0: 3 };
  const bin = Buffer.concat([new Uint8Array(data.buffer), new Uint8Array(indices.buffer)]);
  return pack(
    {
      asset: { version: "2.0" },
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ mesh: 0 }],
      meshes: [
        {
          primitives: [attributes, extra, attributes].map((attributes) => ({
            attributes,
            indices: 4,
          })),
        },
      ],
      buffers: [{ byteLength: bin.byteLength }],
      bufferViews: [
        { buffer: 0, byteLength: data.byteLength, byteStride: 56 },
        { buffer: 0, byteOffset: data.byteLength, byteLength: indices.byteLength },
      ],
      accessors: [
        ...[0, 12, 24, 40].map((byteOffset) => ({
          bufferView: 0,
          byteOffset,
          count,
          componentType: 5126,
          type: byteOffset < 24 ? "VEC3" : "VEC4",
        })),
        { bufferView: 1, type: "SCALAR", componentType: 5125, count: indices.length },
      ],
    },
    bin,
  );
}

let dir: string;
let result: {
  file: string;
  sha256: string;
  bytes: number;
  parts: number;
  pages: number;
  blocks: number;
  totalBytes: number;
  rootBytes: number;
};
const run = async () =>
  JSON.parse(
    (
      await promisify(execFile)(process.execPath, [
        "--conditions=crystal",
        command,
        join(dir, "input.glb.gz"),
        dir,
        String(options.leafTriangles),
      ])
    ).stdout,
  );
before(async () => {
  dir = await mkdtemp(join(tmpdir(), "crystal-blocks-"));
  await writeFile(join(dir, "input.glb.gz"), gzipSync(source()));
  result = await run();
});
after(async () => {
  if (dir) await rm(dir, { recursive: true, force: true });
});

test("Packing every primitive is reproducible and siblings share a block separate from the root", async () => {
  assert.deepEqual(await run(), result);
  const bytes = await readFile(join(dir, "index.cgb"));
  assert.equal(result.file, "index.cgb");
  assert.equal(result.bytes, bytes.length);
  assert.equal(result.sha256, hash(bytes));
  assert.equal(result.parts, 3);
  assert.ok(result.pages > 9);
  assert.equal(result.blocks, 4);
  assert.ok(result.rootBytes + result.bytes < result.totalBytes);
  const { parts } = JSON.parse(gunzipSync(bytes).toString());
  const glb = parseGLB(source());
  try {
    for (const [i, primitive] of glb.primitives.entries()) {
      const { manifest } = compileMesh(primitive.mesh, options);
      const part = parts[i];
      assert.deepEqual(part.manifest, manifest);
      assert.deepEqual(part.blocks[0].pages, [0]);
      assert.equal(part.blocks[1].pages.length, manifest.pages.length - 1);
    }
  } finally {
    glb.destroy();
  }
});

async function site(intercept?: (file: string, res: ServerResponse) => boolean) {
  const requests: string[] = [];
  const server = createServer((req, res) => {
    const file = (req.url ?? "").slice(1);
    requests.push(file);
    if (intercept?.(file, res)) return;
    if (!/^[\w-]+\.cgb$/.test(file)) return res.writeHead(404).end();
    readFile(join(dir, file)).then(
      (data) => res.end(data),
      () => res.writeHead(404).end(),
    );
  });
  await new Promise<void>((resolve, reject) =>
    server.once("error", reject).listen(0, "127.0.0.1", resolve),
  );
  const addr = server.address();
  assert.ok(addr && typeof addr === "object");
  const url = new URL(`http://127.0.0.1:${addr.port}/index.cgb`);
  return {
    entry: { url, sha256: result.sha256, bytes: result.bytes },
    requests,
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}

test("A manifest read fetches no page and block data is bit-exact including tangents and alpha", async (t) => {
  const host = await site();
  t.after(host.close);
  const memory = new Memory();
  const pack = await openBlocks(host.entry, { memory });
  t.after(() => pack.destroy());
  assert.deepEqual(host.requests, ["index.cgb"]);
  const signal = new AbortController().signal;
  const glb = parseGLB(source());
  t.after(() => glb.destroy());
  assert.equal(pack.parts.length, glb.primitives.length);
  for (const [i, part] of pack.parts.entries()) {
    const { manifest, pages } = compileMesh(glb.primitives[i].mesh, options);
    assert.deepEqual(part.manifest, manifest);
    const root = await part.read(manifest.pages[0], signal);
    assert.deepEqual(root, pages[0]);
    root.fill(0);
    assert.deepEqual(await part.read(manifest.pages[0], signal), pages[0]);
    const rest = await Promise.all(manifest.pages.slice(1).map((page) => part.read(page, signal)));
    assert.deepEqual(rest, pages.slice(1));
  }
  await pack.idle();
  assert.equal(host.requests.length, 5);
  assert.equal(pack.stats().loads, 4);
  assert.ok(pack.stats().hits >= 3);
  assert.ok(pack.stats().joined > 0);
  assert.equal(pack.stats().downloaded, result.totalBytes);
  assert.ok(memory.status().ram.used > pack.stats().cachedBytes);
  pack.destroy();
  assert.equal(memory.status().ram.used, 0);
});

test("Consumers cancel independently, the queue is bounded by active transfers and closing drains both", async (t) => {
  const host = await site();
  t.after(host.close);
  const memory = new Memory();
  const life = new AbortController();
  const pack = await openBlocks(host.entry, {
    memory,
    maxLoads: 1,
    cacheBytes: 0,
    signal: life.signal,
  });
  t.after(() => pack.destroy());
  const { manifest, read } = pack.parts[0];
  const [root, child] = manifest.pages;
  const first = new AbortController(),
    second = new AbortController();
  const shared = read(root, first.signal);
  const survivor = read(root, second.signal);
  const queued = read(child, first.signal);
  assert.equal(pack.stats().active, 1);
  assert.equal(pack.stats().queued, 1);
  first.abort();
  await Promise.all([
    assert.rejects(shared, { name: "AbortError" }),
    assert.rejects(queued, { name: "AbortError" }),
  ]);
  assert.equal((await survivor).byteLength, root.bytes);
  await pack.idle();
  assert.equal(host.requests.length, 2);
  assert.equal(pack.stats().cachedBytes, 0);
  const cancelled = read(root, second.signal);
  second.abort();
  const replacement = read(root, life.signal);
  await assert.rejects(cancelled, { name: "AbortError" });
  assert.equal((await replacement).byteLength, root.bytes);
  await pack.idle();
  const inFlight = read(child, life.signal);
  const waiting = read(root, new AbortController().signal);
  life.abort();
  await Promise.all([
    assert.rejects(inFlight, { name: "AbortError" }),
    assert.rejects(waiting, { name: "AbortError" }),
  ]);
  await pack.idle();
  assert.equal(pack.stats().active, 0);
  assert.equal(pack.stats().queued, 0);
  assert.equal(pack.stats().errors, 0);
  assert.equal(memory.status().count, 0);
  await assert.rejects(read(root, new AbortController().signal), /closed/);
});

test("Rejection before download, failed integrity and stale range requests never poison retry", async (t) => {
  let corrupt = true;
  const host = await site((file, res) => {
    if (!corrupt || file === "index.cgb") return false;
    corrupt = false;
    readFile(join(dir, file)).then((bytes) => {
      bytes[4] ^= 1;
      res.end(bytes);
    });
    return true;
  });
  t.after(host.close);
  const memory = new Memory({ ram: 2 ** 20 });
  await assert.rejects(openBlocks(host.entry, { memory: new Memory({ ram: 1 }) }), BudgetError);
  await assert.rejects(openBlocks(host.entry, { memory, maxLoads: 0 }), RangeError);
  await assert.rejects(openBlocks(host.entry, { memory, signal: AbortSignal.abort() }), {
    name: "AbortError",
  });
  assert.equal(host.requests.length, 0);
  const pack = await openBlocks(host.entry, { memory });
  t.after(() => pack.destroy());
  const { manifest, read } = pack.parts[0];
  const root = manifest.pages[0],
    signal = new AbortController().signal;
  await assert.rejects(read({ ...root, offset: 4 }, signal), /page request/);
  const baseline = memory.status().ram.used;
  const held = memory.reserve("Existing assets", { ram: memory.status().ram.limit - baseline });
  await assert.rejects(read(root, signal), BudgetError);
  held.release();
  assert.deepEqual(host.requests, ["index.cgb"]);
  await assert.rejects(read(root, signal));
  assert.equal(memory.status().ram.used, baseline);
  assert.equal(pack.stats().errors, 2);
  assert.equal(pack.stats().cached, 0);
  assert.equal((await read(root, signal)).length, root.bytes);
  assert.equal(host.requests.length, 3);
  assert.equal(host.requests[1], host.requests[2]);
  pack.trim();
  assert.equal(memory.status().ram.used, baseline);
});

test("verified bytes can outlive decoded data and yield to RAM pressure without new traffic on a hit", async (t) => {
  const host = await site();
  t.after(host.close);
  const memory = new Memory({ ram: 1024 ** 2, idleFrames: 2 });
  await assert.rejects(openBlocks(host.entry, { compressedBytes: -1 }), RangeError);
  const pack = await openBlocks(host.entry, {
    memory,
    compressedBytes: result.totalBytes,
    cacheBytes: 0,
  });
  t.after(() => pack.destroy());
  const { manifest, read } = pack.parts[0];
  const signal = new AbortController().signal;
  const root = manifest.pages[0];
  const first = await read(root, signal);
  assert.equal(pack.stats().cachedBytes, 0);
  assert.ok(pack.stats().compressedBytes > 0);
  assert.equal(pack.stats().compressedBytes, memory.status().ram.idle);
  memory.advance();
  assert.deepEqual(await read(root, signal), first);
  memory.advance();
  assert.equal(host.requests.length, 2);
  assert.equal(pack.stats().compressedHits, 1);
  assert.equal(pack.stats().loads, 1);
  assert.ok(pack.stats().compressedBytes > 0);
  const baseline = pack.stats().directoryBytes;
  memory.reserve("Scene change", { ram: memory.status().ram.limit - baseline }).release();
  assert.equal(pack.stats().compressedBytes, 0);
  assert.equal(memory.status().evicted.pressure, 1);
  assert.deepEqual(await read(root, signal), first);
  assert.equal(host.requests.length, 3);
  memory.advance();
  memory.advance();
  assert.equal(pack.stats().compressedBytes, 0);
  assert.equal(memory.status().ram.used, baseline);
  await read(root, signal);
  const pending = read(root, signal);
  pack.destroy();
  await assert.rejects(pending, { name: "AbortError" });
  await pack.idle();
  assert.equal(memory.status().ram.used, 0);
});

test("the shared ledger can reclaim decoded blocks while preserving page copies", async (t) => {
  const host = await site();
  t.after(host.close);
  const memory = new Memory();
  const pack = await openBlocks(host.entry, { memory, compressedBytes: result.totalBytes });
  t.after(() => pack.destroy());
  const { manifest, read } = pack.parts[0];
  const signal = new AbortController().signal;
  const root = await read(manifest.pages[0], signal);
  const { directoryBytes, cachedBytes, compressedBytes } = pack.stats();
  assert.ok(compressedBytes > 0 && cachedBytes > 0);
  assert.equal(memory.status().ram.idle, cachedBytes + compressedBytes);
  memory.trim();
  assert.equal(pack.stats().cached, 0);
  assert.equal(pack.stats().compressedBytes, 0);
  assert.equal(memory.status().ram.used, directoryBytes);
  assert.deepEqual(await read(manifest.pages[0], signal), root);
  pack.trim();
  assert.equal(memory.status().ram.used, directoryBytes);
});

test("Root and refinement blocks share an LRU which releases its ledger entries on trim", async (t) => {
  const host = await site();
  t.after(host.close);
  const { parts } = JSON.parse(gunzipSync(await readFile(join(dir, "index.cgb"))).toString());
  const memory = new Memory();
  const cap = parts[0].manifest.pages.reduce((n: number, p: { bytes: number }) => n + p.bytes, 0);
  const pack = await openBlocks(host.entry, { memory, cacheBytes: cap });
  t.after(() => pack.destroy());
  const [a, b] = pack.parts;
  const signal = new AbortController().signal;
  await a.read(a.manifest.pages[0], signal);
  await b.read(b.manifest.pages[0], signal);
  await a.read(a.manifest.pages[0], signal);
  await a.read(a.manifest.pages[1], signal);
  assert.equal(pack.stats().cachedBytes, cap);
  assert.equal(pack.stats().evictions, 1);
  await a.read(a.manifest.pages[0], signal);
  assert.equal(pack.stats().loads, 3);
  await b.read(b.manifest.pages[0], signal);
  assert.equal(pack.stats().loads, 4);
  pack.trim();
  assert.equal(memory.status().ram.used, pack.stats().directoryBytes);
});

test("Directory integrity, exact sizes, references and independent roots are checked before publishing", async (t) => {
  const original = await readFile(join(dir, "index.cgb"));
  let data = original;
  const host = await site((_, res) => {
    res.end(data);
    return true;
  });
  t.after(host.close);
  const memory = new Memory();
  const entry = () => ({ ...host.entry, sha256: hash(data), bytes: data.length });
  await assert.rejects(openBlocks({ ...entry(), bytes: data.length - 1 }, { memory }));
  await assert.rejects(openBlocks({ ...entry(), sha256: hash(new Uint8Array(1)) }, { memory }));
  await assert.rejects(openBlocks({ ...entry(), sha256: "invalid" }, { memory }), RangeError);
  const url = new URL(host.entry.url);
  url.username = "blocked";
  await assert.rejects(openBlocks({ ...entry(), url }, { memory }), RangeError);
  assert.equal(host.requests.length, 2);
  const index = JSON.parse(gunzipSync(original).toString());
  const blocks = index.parts[0].blocks;
  blocks[0].pages.push(1);
  data = gzipSync(JSON.stringify(index));
  await assert.rejects(openBlocks(entry(), { memory }), /standalone/);
  blocks[0].pages.pop();
  blocks[1].pages.push(99_999);
  data = gzipSync(JSON.stringify(index));
  await assert.rejects(openBlocks(entry(), { memory }), /Unknown/);
  data = Buffer.from(original);
  data.writeUInt32LE(2 ** 24, data.length - 4);
  await assert.rejects(openBlocks(entry(), { memory }), RangeError);
  assert.equal(memory.status().count, 0);
});

test("A geometry request never follows redirects", async (t) => {
  const host = await site((file, res) => {
    if (file !== "index.cgb") return false;
    res.writeHead(302, { Location: "/other.cgb" }).end();
    return true;
  });
  t.after(host.close);
  const memory = new Memory();
  await assert.rejects(openBlocks(host.entry, { memory }));
  assert.deepEqual(host.requests, ["index.cgb"]);
  assert.equal(memory.status().count, 0);
});

test("Destroy while awaiting an HTTP body aborts readers and drops all directory references", async (t) => {
  let notify = () => {};
  const started = new Promise<void>((resolve) => {
    notify = resolve;
  });
  const host = await site((file, res) => {
    if (file === "index.cgb") return false;
    res.write(new Uint8Array([31, 139]));
    notify();
    return true;
  });
  t.after(host.close);
  const memory = new Memory();
  const pack = await openBlocks(host.entry, { memory });
  t.after(() => pack.destroy());
  const { manifest, read } = pack.parts[0];
  const request = read(manifest.pages[0], new AbortController().signal);
  await started;
  assert.ok(memory.status().ram.used > pack.stats().directoryBytes);
  pack.destroy();
  await assert.rejects(request, { name: "AbortError" });
  await pack.idle();
  assert.equal(memory.status().ram.used, 0);
  assert.equal(pack.parts.length, 0);
});

test("Corrupt geometry references and gzip expansion overruns are rejected even with matching hashes", async (t) => {
  const directory = JSON.parse(gunzipSync(await readFile(join(dir, "index.cgb"))).toString());
  const part = directory.parts[0],
    root = part.blocks[0];
  const file = Buffer.from(root.sha256, "base64").toString("base64url");
  const decoded = gunzipSync(await readFile(join(dir, `${file}.cgb`)));
  decoded[4 + decoded.readUInt32LE(0) * 48] = 1;
  const block = gzipSync(decoded);
  Object.assign(root, { sha256: hash(block), bytes: block.length });
  let index = gzipSync(JSON.stringify(directory));
  const host = await site((name, res) => {
    res.end(name === "index.cgb" ? index : block);
    return true;
  });
  t.after(host.close);
  const memory = new Memory();
  const entry = () => ({ ...host.entry, sha256: hash(index), bytes: index.length });
  const pack = await openBlocks(entry(), { memory });
  const { read, manifest } = pack.parts[0];
  await assert.rejects(read(manifest.pages[0], new AbortController().signal), /dictionary/);
  assert.equal(pack.stats().cached, 0);
  pack.destroy();
  index = gzipSync(new Uint8Array(2 ** 20));
  index.writeUInt32LE(256, index.length - 4);
  await assert.rejects(openBlocks(entry(), { memory }));
  assert.equal(memory.status().ram.used, 0);
});

import { createPackedCache, withPackedBytes } from "@crystal/streaming";

test("A single packed terrain tile verifies integrity and reserves compressed and expanded bytes before transfer", async (t) => {
  const data = Buffer.from([11, 3, 47, 199, 21, 217, 9]);
  const gzip = gzipSync(data);
  const siteUnderTest = await site((_, res) => {
    res.end(gzip);
    return true;
  });
  t.after(siteUnderTest.close);
  const ref = {
    url: siteUnderTest.entry.url,
    bytes: gzip.length,
    unpacked: data.length,
    sha256: hash(gzip),
  };
  const memory = new Memory();
  const result = await withPackedBytes(ref, memory, async (samples) => {
    await Promise.resolve();
    assert.equal(memory.status().ram.used, data.length + gzip.length);
    return samples.slice();
  });
  assert.deepEqual(result, Uint8Array.from(data));
  assert.equal(memory.status().count, 0);
  const skip = () => assert.fail("Unverified terrain was decoded");
  await assert.rejects(withPackedBytes(ref, new Memory({ ram: gzip.length }), skip), BudgetError);
  const stop = new AbortController();
  stop.abort();
  await assert.rejects(withPackedBytes(ref, memory, skip, stop.signal), { name: "AbortError" });
  for (const bad of [
    { url: new URL("file:///untrusted") },
    { unpacked: -1 },
    { unpacked: 1024 ** 3 },
    { sha256: "bad" },
  ])
    await assert.rejects(withPackedBytes({ ...ref, ...bad }, memory, skip), RangeError);
  assert.equal(siteUnderTest.requests.length, 1);
  for (const bad of [
    { bytes: ref.bytes + 1 },
    { unpacked: ref.unpacked + 1 },
    { unpacked: ref.unpacked - 1 },
    { sha256: hash(data) },
  ])
    await assert.rejects(withPackedBytes({ ...ref, ...bad }, memory, skip));
  await assert.rejects(
    withPackedBytes(ref, memory, () => {
      throw Error("Consumer failure");
    }),
    /Consumer failure/,
  );
  assert.equal(memory.status().count, 0);
});

test("Verified tile gzip survives GPU churn and leaves under local or global memory pressure", async (t) => {
  const data = Buffer.from([17, 28, 32, 4, 9, 7, 11]);
  const gzip = gzipSync(data);
  const local = await site((_, res) => {
    res.end(gzip);
    return true;
  });
  t.after(local.close);
  const entry = {
    url: local.entry.url,
    bytes: gzip.length,
    unpacked: data.length,
    sha256: hash(gzip),
  };
  const memory = new Memory({ ram: 80 });
  const cache = createPackedCache(memory, 32);
  const read = (bytes: Uint8Array) => {
    const v = bytes[0];
    bytes[0] = 0;
    return v;
  };
  for (let i = 0; i < 3; i++) assert.equal(await cache.read(entry, read), 17);
  assert.equal(local.requests.length, 1);
  assert.equal(cache.stats().hits, 2);
  assert.equal(memory.status().ram.idle, gzip.length);
  const stop = new AbortController();
  stop.abort();
  await assert.rejects(cache.read(entry, read, stop.signal), { name: "AbortError" });
  for (const invalid of [
    { url: new URL("file:///wrong") },
    { bytes: entry.bytes + 1 },
    { unpacked: 99 },
    { sha256: hash(data) },
  ])
    await assert.rejects(cache.read({ ...entry, ...invalid }, read));
  assert.equal(cache.stats().bytes, gzip.length);
  const pressure = memory.reserve("Higher priority", { ram: 80 });
  assert.equal(cache.stats().bytes, 0);
  pressure.release();
  assert.equal(await cache.read(entry, read), 17);
  assert.equal(cache.stats().evictions, 1);
  cache.trim();
  assert.equal(memory.status().count, 0);
  await cache.read(entry, async (samples) => {
    cache.destroy();
    await Promise.resolve();
    assert.equal(samples.length, 7);
  });
  assert.equal(memory.status().count, 0);
  await assert.rejects(cache.read(entry, read), /closed/);
});

test("Cached packed reads are billed while held, even when trimmed during consumption", async (t) => {
  const a = Buffer.from([22, 3, 1]),
    b = Buffer.from([113, 3, 9]);
  let buf = gzipSync(a);
  const local = await site((_, res) => {
    res.end(buf);
    return true;
  });
  t.after(local.close);
  const ref = () => ({
    url: local.entry.url,
    bytes: buf.length,
    unpacked: a.length,
    sha256: hash(buf),
  });
  const memory = new Memory();
  const cache = createPackedCache(memory, buf.length);
  await cache.read(ref(), (bytes) => bytes[0]);
  await cache.read(ref(), (bytes) => {
    cache.trim();
    assert.equal(memory.status().ram.used, buf.length + bytes.length);
  });
  assert.equal(memory.status().count, 0);
  await cache.read(ref(), (bytes) => bytes[0]);
  buf = gzipSync(b);
  assert.equal(await cache.read(ref(), (bytes) => bytes[0]), 113);
  assert.equal(cache.stats().bytes, buf.length);
  assert.equal(cache.stats().evictions, 2);
  cache.destroy();
  assert.equal(memory.status().count, 0);
});
