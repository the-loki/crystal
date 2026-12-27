import assert from "node:assert/strict";
import { test } from "node:test";
import { transformPoint } from "@crystal/geometry";
import type { Material, Mesh, MeshData, Renderer } from "@crystal/renderer";
import { Memory } from "@crystal/resources";
import { createSeals } from "../index.ts";

function stage(limit = Infinity) {
  const meshes = new Map<Mesh, MeshData>(),
    materials = new Set<Material>();
  const renderer: Pick<Renderer, "createMesh" | "createMaterial"> = {
    createMesh(data) {
      if (meshes.size >= limit) throw Error("mesh budget");
      assert.ok(data.vertices.every(Number.isFinite));
      const mesh = {
        destroy() {
          meshes.delete(mesh);
        },
      };
      meshes.set(mesh, data);
      return mesh;
    },
    createMaterial({ variant = 0 } = {}) {
      assert.ok(variant >= 850 && variant < 860);
      const m = {
        masked: false,
        maskRevision: 0,
        invalidateMask() {},
        destroy() {
          materials.delete(m);
        },
      };
      materials.add(m);
      return m;
    },
  };
  return { meshes, materials, renderer };
}

test("Twin seals span the real thresholds, keeping the upper sightline clear and opening independently", () => {
  const { meshes, renderer } = stage();
  const seals = createSeals(renderer);
  const eye = [0.8, 2.4, 9] as const;
  try {
    seals.update(eye, 4, [0, 0]);
    for (const z of [16.4, 33.1]) {
      let width = 0,
        depth = 0,
        top = 0,
        lock = false;
      for (const batch of seals.batches) {
        const data = meshes.get(batch.mesh);
        assert.ok(data);
        const v = data.vertices;
        for (const { model } of batch.instances)
          for (let j = 0; j < v.length; j += 12) {
            const [x, y, worldZ] = transformPoint(model, [v[j], v[j + 1], v[j + 2]]);
            if (Math.abs(worldZ - z) > 1) continue;
            top = Math.max(top, y);
            if (!batch.transparent) {
              width = Math.max(width, Math.abs(x));
              if (Math.abs(x) < 0.1 && y > 1 && y < 2) lock = true;
            }
            if (y > 0 && y < 0.055) depth = Math.max(depth, Math.abs(worldZ - z));
          }
      }
      assert.ok(width >= 6 && width < 7.6 && lock);
      assert.ok(depth >= 0.54 && depth < 0.6);
      assert.ok(top > 2 && top < 3.7);
    }
    seals.update(eye, 6, [1, 0]);
    const parts = seals.batches.flatMap((b) => b.instances);
    assert.ok(parts.length > 0 && parts.every((i) => Math.abs(i.model[14] - 33.1) < 1));
    seals.update(eye, 9, [1, 1]);
    assert.ok(seals.batches.every((b) => !b.instances.length));
  } finally {
    seals.destroy();
  }
});

test("Release scatters gold from the moving threshold at replayable positions, then clears the way", () => {
  const { renderer } = stage();
  const s = createSeals(renderer);
  const eye = [-0.8, 2.42, 10] as const;
  try {
    const pose = (step: number) => {
      s.update(eye, 2 + step / 60, [step / 51, 0]);
      return s.batches.flatMap((b) => b.instances.map((i) => [...i.model, i.parameter ?? 0]));
    };
    const start = pose(0);
    const burst = pose(22);
    assert.ok(s.stats.particles >= 80 && s.stats.particles <= 192);
    assert.ok(s.stats.batches <= 4 && s.stats.triangles < 24000);
    assert.ok(burst.length > start.length + 64);
    assert.ok(burst.every((a) => a.every(Number.isFinite)));
    assert.ok(burst.some((a) => a[13] > 2 && a[14] > 16.4));
    assert.ok(burst.some((a) => a[12] < -2 && a[14] < 16.4));
    const revisions = s.batches.map((b) => b.revision);
    assert.deepEqual(pose(22), burst);
    assert.deepEqual(
      s.batches.map((b) => b.revision),
      revisions,
    );
    assert.ok(pose(51).length < start.length);
    assert.equal(s.stats.particles, 0);
    assert.deepEqual(pose(22), burst);
    assert.deepEqual(pose(0), start);
    const idle = s.batches.map((b) => b.revision);
    s.update([0.4, 2.22, 8], 7, [0, 0]);
    assert.deepEqual(
      s.batches.map((b) => b.revision),
      idle,
    );
  } finally {
    s.destroy();
  }
});

test("Invalid frames do not corrupt batches and simultaneous releases remain bounded", () => {
  const { renderer, meshes, materials } = stage();
  const memory = new Memory();
  const seals = createSeals(renderer, { memory });
  const eye = [-0.17, 2, 11] as const;
  try {
    assert.ok(memory.usage().ram.used > 0 && memory.usage().ram.used < 32 * 1024);
    seals.update(eye, 0, [0, 0]);
    assert.throws(() => seals.update(eye, NaN, [1, 0]), RangeError);
    assert.throws(() => seals.update(eye, 1, [1, NaN]), RangeError);
    assert.throws(() => seals.update([0, 1, Infinity], 1, [0, 0]), RangeError);
    assert.equal(seals.stats.instances, 8);
    for (let i = 0; i <= 51; i++) {
      seals.update(eye, i / 60, [i / 51, i / 51]);
      assert.ok(seals.stats.particles <= 320);
      assert.ok(seals.stats.batches <= 4 && seals.stats.bytes < 800000);
      for (const row of seals.batches)
        for (const item of row.instances) assert.ok(item.model.every(Number.isFinite));
    }
    assert.equal(seals.stats.instances, 0);
  } finally {
    seals.destroy();
    seals.destroy();
  }
  assert.equal(memory.status().count, 0);
  assert.equal(meshes.size + materials.size, 0);
  assert.equal(seals.batches.length, 0);
  assert.throws(() => seals.update(eye, 0, [0, 0]), /disposed/);
});

test("Mid-upload or transform budget failure unwinds every seal resource", () => {
  const { renderer, meshes, materials } = stage(2);
  const memory = new Memory();
  assert.throws(() => createSeals(renderer, { memory }), /mesh budget/);
  assert.throws(() => createSeals(renderer, { memory: new Memory({ ram: 1 }) }));
  assert.equal(meshes.size + materials.size, 0);
  assert.equal(memory.status().count, 0);
});
