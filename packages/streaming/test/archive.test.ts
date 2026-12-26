import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { Catalog } from "@crystal/agent";
import { surface } from "@crystal/geometry";
import type { MeshData } from "@crystal/renderer";
import { BudgetError, Memory } from "@crystal/resources";
import { type MeshRange, openMesh, openMeshCut } from "@crystal/streaming";
import { geometryOperations } from "@crystal/streaming/agent";
import { compileMesh } from "@crystal/streaming/compiler";

test("An explicit mesh cut decodes every leaf once, rebases indices and uploads a single mesh", async () => {
  for (const depth of [0, 2, undefined]) {
    const { manifest, mesh, memory, reads, installed, factory, read } = setup();
    const result = await openMeshCut(factory, manifest, read, {
      memory,
      ...(depth !== undefined && { depth }),
    });
    const [data] = installed;
    const expected = manifest.pages.filter((p) => !p.children.length);
    assert.equal(installed.size, 1);
    assert.equal(result.triangles, data.indices.length / 3);
    assert.equal(memory.status().ram.used, 0);
    if (depth === undefined) {
      assert.deepEqual(
        reads,
        expected.map((p) => p.id),
      );
      assert.equal(data.indices.length, mesh.indices.length);
      assert.equal(
        data.vertices.length / 12,
        expected.reduce((n, v) => n + v.vertices, 0),
      );
    } else if (!depth) {
      assert.deepEqual(reads, [0]);
      assert.equal(result.triangles, manifest.pages[0].triangles);
    } else assert.ok(reads.length > 1 && data.indices.length < mesh.indices.length);
    let first = 0,
      offset = 0;
    for (const id of reads) {
      const n = manifest.pages[id];
      assert.ok(
        data.indices
          .slice(first, first + n.triangles * 3)
          .every((i) => i >= offset && i < offset + n.vertices),
      );
      first += n.triangles * 3;
      offset += n.vertices;
    }
    assert.ok(data.vertexAlpha?.every((x) => x === 0.5));
    result.mesh.destroy();
    assert.equal(installed.size, 0);
  }
});
test("Mesh cuts reserve before reading, release after corruption and never upload partial results", async () => {
  const { manifest, factory, memory, read, installed, reads } = setup();
  for (const depth of [-1, 0.1, Infinity])
    await assert.rejects(openMeshCut(factory, manifest, read, { memory, depth }), RangeError);
  await assert.rejects(
    openMeshCut(factory, manifest, read, { memory: new Memory({ ram: 2 }) }),
    BudgetError,
  );
  assert.equal(reads.length, 0);
  const controller = new AbortController();
  await assert.rejects(
    openMeshCut(
      factory,
      manifest,
      async (range, signal) => {
        const data = await read(range, signal);
        controller.abort();
        return data;
      },
      { memory, signal: controller.signal },
    ),
    { name: "AbortError" },
  );
  assert.equal(memory.status().ram.used, 0);
  await assert.rejects(
    openMeshCut(factory, manifest, async (range, signal) => (await read(range, signal)).slice(4), {
      memory,
    }),
    RangeError,
  );
  assert.equal(installed.size, 0);
  assert.equal(memory.status().ram.used, 0);
});

const near = { position: [0.15, 0.1, -0.14], height: 720, fovY: 1, errorPixels: 0.01 } as const;
const far = { ...near, position: [20, 1e8, 2] } as const;
function setup() {
  const mesh = surface(24, 24, (u, v) => [u, 0.05 * Math.sin(u * 10) * Math.cos(v * 7), -v]);
  const vertexAlpha = Float32Array.from({ length: mesh.vertices.length / 12 }, () => 0.5);
  const { manifest, pages } = compileMesh({ ...mesh, vertexAlpha }, { leafTriangles: 96 });
  const blob = new Blob(pages);
  const memory = new Memory();
  const reads: number[] = [];
  const installed = new Set<MeshData>();
  const factory = {
    createMesh(data: MeshData) {
      assert.equal(data.vertexAlpha?.[0], 0.5);
      assert.ok(
        memory.status().ram.used >=
          data.vertices.byteLength + data.indices.byteLength + data.vertices.length / 3,
      );
      installed.add(data);
      return { destroy: () => installed.delete(data) };
    },
  };
  const read = async ({ id, offset, bytes }: MeshRange, signal: AbortSignal) => {
    signal.throwIfAborted();
    assert.ok(memory.status().ram.used >= bytes);
    reads.push(id);
    return new Uint8Array(await blob.slice(offset, offset + bytes).arrayBuffer());
  };
  return { manifest, pages, mesh, memory, reads, installed, factory, read };
}

test("Range loading charges only requested payloads and refines independent clusters", async () => {
  const { manifest, pages, mesh, memory, reads, installed, factory, read } = setup();
  const stream = await openMesh(factory, JSON.parse(JSON.stringify(manifest)), read, {
    memory,
    maxLoads: 2,
    surface: "stone",
    batch: { castShadow: false },
  });
  try {
    const root = stream.update(far);
    assert.deepEqual(reads, [0]);
    assert.equal(memory.status().ram.used, 0);
    assert.equal(root.length, 1);
    assert.equal(root[0].surface, "stone");
    assert.equal(root[0].castShadow, false);
    assert.equal(stream.stats().selectedTriangles, manifest.pages[0].triangles);
    const coarse = stream.update(near);
    assert.equal(coarse[0], root[0]);
    assert.equal(reads.length, 3);
    const close = await stream.settle(near);
    assert.ok(close.length > 4);
    assert.equal(stream.stats().selectedTriangles, mesh.indices.length / 3);
    assert.equal(
      stream.stats().residentBytes,
      pages.reduce((n, p) => n + p.byteLength, 0),
    );
    assert.equal(reads.length, pages.length);
    assert.equal(memory.status().ram.used, 0);
    stream.update(far);
    assert.equal(installed.size, 1);
    assert.equal(stream.stats().released, pages.length - 1);
    assert.equal(stream.stats().residentBytes, pages[0].byteLength);
  } finally {
    stream.destroy();
    assert.equal(installed.size, 0);
    assert.equal(memory.status().count, 0);
  }
});

test("Archive validation rejects invalid addressing and root budget before I/O", async () => {
  const { manifest, read, factory, reads, memory } = setup();
  const mutate = (i: number, changes: object) => ({
    ...manifest,
    pages: manifest.pages.map((p, j) => (i === j ? { ...p, ...changes } : p)),
  });
  const root = manifest.pages[0];
  for (const invalid of [
    mutate(0, { children: [0, 1] }),
    mutate(0, { children: [1, 1] }),
    mutate(0, { children: [] }),
    mutate(1, { offset: 0 }),
    mutate(1, { error: root.error + 1 }),
    mutate(1, { max: [3, 4, 5] }),
    mutate(0, { bytes: 8 }),
  ])
    await assert.rejects(openMesh(factory, invalid, read, { memory }), /page|manifest/i);
  await assert.rejects(
    openMesh(factory, manifest, read, { memory: new Memory({ ram: root.bytes - 1 }) }),
    BudgetError,
  );
  await assert.rejects(
    openMesh(factory, manifest, read, { maxBytes: root.bytes - 1, memory }),
    /budget/i,
  );
  await assert.rejects(openMesh(factory, manifest, read, { memory, signal: AbortSignal.abort() }), {
    name: "AbortError",
  });
  assert.equal(reads.length, 0);
  await assert.rejects(
    openMesh(factory, manifest, async () => new Uint8Array(8), { memory }),
    /payload|size/i,
  );
  assert.equal(memory.status().count, 0);
});

test("Corrupt child bytes keep the fallback visible until an authorized retry", async () => {
  const { manifest, read, factory, memory, pages } = setup();
  let bad = true;
  const root = manifest.pages[0];
  const stream = await openMesh(
    factory,
    manifest,
    async (range, signal) => {
      const bytes = await read(range, signal);
      if (bad && range.id === 1) new Float32Array(bytes.buffer)[0] = 1e4;
      return bytes;
    },
    { memory },
  );
  const catalog = new Catalog();
  const detach = catalog.install(geometryOperations(stream, "rock"));
  const reader = catalog.connect(["read"]),
    admin = catalog.connect(["read", "debug", "write"]);
  try {
    assert.equal((await stream.settle(near)).length, 1);
    assert.match(stream.stats().failed["1"], /bound/i);
    assert.ok((await reader.invoke("rock.stats")).ok);
    assert.ok(!(await reader.invoke("rock.page", { id: "0" })).ok);
    assert.ok((await admin.invoke("rock.page", { id: "0" })).ok);
    assert.ok(!(await reader.invoke("rock.retry")).ok);
    bad = false;
    assert.ok((await admin.invoke("rock.retry")).ok);
    const limit = root.bytes + root.children.reduce((n, i) => n + pages[i].byteLength, 0);
    assert.ok((await admin.invoke("rock.limits", { maxBytes: limit, maxLoads: 1 })).ok);
    assert.ok(!(await admin.invoke("rock.limits", { maxBytes: 1 })).ok);
    assert.equal((await stream.settle(near)).length, 2);
    assert.equal(stream.stats().budgetLimited, 2);
    assert.equal(stream.stats().maxLoads, 1);
    assert.equal(stream.stats().residentBytes, limit);
  } finally {
    detach();
    stream.destroy();
  }
});

test("Canceling the root read waits for the loader before returning RAM", async () => {
  const { manifest, read, factory, memory } = setup();
  const controller = new AbortController();
  const failed = openMesh(
    factory,
    manifest,
    async (page, signal) => {
      const bytes = await read(page, signal);
      await setImmediate();
      return bytes;
    },
    { memory, signal: controller.signal },
  );
  controller.abort();
  assert.equal(memory.status().ram.used, manifest.pages[0].bytes);
  await assert.rejects(failed, { name: "AbortError" });
  assert.equal(memory.status().count, 0);
});

test("A projection can suppress off-screen detail while retaining a complete fallback", async () => {
  const { manifest, read, factory, memory, reads, mesh } = setup();
  const stream = await openMesh(factory, manifest, read, { memory });
  const viewProjection = new Float32Array([2, 0, 0, 0, 0, 0, -0.5, 0, 0, 2, 0, 0, 4, 1, 0.5, 1]);
  try {
    const view = { ...near, viewProjection };
    assert.equal((await stream.settle(view)).length, 1);
    assert.deepEqual(reads, [0]);
    viewProjection[0] = 8;
    viewProjection[12] = -1;
    const partial = await stream.settle(view);
    const active = stream.stats();
    assert.ok(partial.length > 1 && active.selectedTriangles < mesh.indices.length / 3);
    const stable = stream.update(view);
    assert.equal(stable, partial, "A settled view allocated a fresh batch list");
    viewProjection[0] = 2;
    await stream.settle(view);
    assert.equal(stream.stats().selectedTriangles, mesh.indices.length / 3);
    viewProjection[14] = -2;
    assert.equal((await stream.settle(view)).length, 1);
    viewProjection[14] = NaN;
    assert.throws(() => stream.update(view), /projection/);
  } finally {
    stream.destroy();
  }
});

test("Static placement transforms selection bounds and errors without touching asset data", async () => {
  const { manifest, read, factory, memory } = setup();
  const model = new Float32Array([0, 0, 2, 0, 0, 4, 0, 0, -3, 0, 0, 0, 100, 6, 9, 1]);
  const stream = await openMesh(factory, manifest, read, {
    memory,
    instance: { model, roughness: 0.87 },
  });
  try {
    model[12] = 0;
    const info = stream.page("0");
    assert.equal(info.min[0], 100);
    assert.equal(info.max[0], 103);
    assert.equal(info.min[2], 9);
    assert.equal(info.max[2], 11);
    assert.equal(info.error, 4 * manifest.pages[0].error);
    const view = { ...near, height: 60, errorPixels: 1 };
    const far = await stream.settle(view);
    assert.equal(far.length, 1);
    assert.equal(far[0].instances[0].model[12], 100);
    assert.equal(far[0].instances[0].roughness, 0.87);
    assert.ok((await stream.settle({ ...view, position: [101, 6, 10] })).length > 1);
  } finally {
    stream.destroy();
  }
});
