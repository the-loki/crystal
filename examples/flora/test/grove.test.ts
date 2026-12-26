import assert from "node:assert/strict";
import { test } from "node:test";
import { createGrove, type Plant } from "@crystal/flora";
import type { MaterialOptions, MeshData } from "@crystal/renderer";
import { Memory } from "@crystal/resources";

function mock(fail = -1) {
  const items = new Set<unknown>();
  const geometry: MeshData[] = [];
  const variants: number[] = [];
  function keep() {
    const item = {
      destroy() {
        items.delete(item);
      },
    };
    items.add(item);
    return item;
  }
  return {
    items,
    geometry,
    variants,
    createMesh(data: MeshData) {
      if (geometry.length === fail) throw Error("Mesh budget exceeded");
      geometry.push(data);
      return keep();
    },
    createMaterial({ variant = 0 }: MaterialOptions = {}) {
      variants.push(variant);
      return { ...keep(), masked: false, maskRevision: 0, invalidateMask() {} };
    },
  };
}

test("A field shares geometry, respects root transforms and changes level only across a hysteresis band", () => {
  const renderer = mock();
  const memory = new Memory();
  const plants: Plant[] = Array.from({ length: 4096 }, (_, i) => ({
    kind: "grass",
    position: [(i % 64) * 0.01, 0, Math.floor(i / 64) * 0.01],
    height: 0.5,
    yaw: 0,
  }));
  const grove = createGrove(renderer, plants, { seed: 77, memory });
  const near = grove.update([0, 1, 0]);
  assert.equal(near.length, 1);
  assert.equal(near[0].instances.length, plants.length);
  assert.equal(grove.stats.near, plants.length);
  const triangles = grove.stats.triangles;
  const first = near[0];
  const stamp = first.revision;
  const plant = first.instances[371];
  assert.equal(plant.model[5], 0.5);
  assert.deepEqual(Array.from(plant.model.slice(12, 15)), plants[371].position.map(Math.fround));
  assert.equal(grove.update([0, 1.01, 0])[0], first);
  assert.equal(first.revision, stamp);
  assert.ok(grove.stats.atlasBytes === 0 && memory.status().ram.used >= plants.length * 64);
  const far = grove.update([0, 1, 22]);
  assert.equal(far.length, 1);
  assert.notEqual(far[0].mesh, first.mesh);
  assert.equal(grove.stats.far, plants.length);
  assert.ok(grove.stats.triangles < triangles / 3);
  grove.update([0, 1, 500]);
  assert.equal(grove.stats.skipped, plants.length);
  assert.equal(grove.batches.length, 0);
  assert.equal(grove.update([0, 1, 0])[0], first);
  assert.ok(renderer.geometry.length <= 3);
  grove.destroy();
  grove.destroy();
  assert.equal(renderer.items.size, 0);
  assert.equal(memory.status().count, 0);
  assert.throws(() => grove.update([0, 0, 0]), /destroyed/i);
});

const kinds: Plant["kind"][] = [
  "pine",
  "cypress",
  "palm",
  "banyan",
  "shrub",
  "fern",
  "ivy",
  "lavender",
  "moss",
  "grass",
];

test("Each species has its own normalized silhouette and three finite levels of detail", () => {
  const renderer = mock();
  const plants = kinds.map<Plant>((kind) => ({ kind, height: 1, position: [0, 0, 0] }));
  const grove = createGrove(renderer, plants);
  try {
    const batches = grove.update([0, 0, 0]);
    assert.equal(batches.length, kinds.length);
    assert.equal(new Set(renderer.variants).size, kinds.length);
    assert.ok(renderer.variants.every((n) => n >= 500 && n < 550));
    const widths = new Map<string, number>();
    for (const [i, kind] of kinds.entries()) {
      const group = renderer.geometry.slice(i * 3, i * 3 + 3);
      assert.equal(group.length, 3);
      for (const [j, { vertices, indices }] of group.entries()) {
        assert.ok(
          indices.length > 0 &&
            indices.length % 3 === 0 &&
            indices.every((x) => x < vertices.length / 12),
        );
        assert.ok(vertices.every(Number.isFinite));
        if (j > 0)
          assert.ok(indices.length < group[j - 1].indices.length * 0.85, `${kind} level ${j}`);
        let top = -Infinity,
          root = Infinity,
          side = 0;
        for (let at = 0; at < vertices.length; at += 12) {
          const y = vertices[at + 1] * (kind === "ivy" ? -1 : 1);
          top = Math.max(top, y);
          root = Math.min(root, Math.abs(y));
          side = Math.max(side, Math.hypot(vertices[at], vertices[at + 2]));
          assert.ok(
            Math.abs(Math.hypot(vertices[at + 3], vertices[at + 4], vertices[at + 5]) - 1) < 1e-5,
          );
          assert.ok(vertices[at + 11] >= 0 && vertices[at + 11] <= 1);
        }
        assert.equal(top, 1);
        assert.ok(root < 0.08, `${kind} base ${root}`);
        if (!j) widths.set(kind, side);
      }
    }
    assert.ok(Number(widths.get("pine")) > 0.32);
    assert.ok(Number(widths.get("banyan")) > 0.45);
    assert.ok(Number(widths.get("cypress")) < 0.19);
    assert.ok(Number(widths.get("palm")) < 0.56);
    assert.ok(Number(widths.get("moss")) > 1.2);
  } finally {
    grove.destroy();
  }
});

test("Wind bends rooted growth deterministically and a repeated timestamp stays cached", () => {
  const plant: Plant = { kind: "palm", position: [1, 0, 0], height: 6 };
  const a = createGrove(mock(), [plant], { seed: 77, wind: 1 });
  const b = createGrove(mock(), [plant], { seed: 77, wind: 1 });
  try {
    const [first] = a.update([1, 0, 2], 0.5);
    const model = first.instances[0].model.slice();
    const revision = first.revision;
    assert.deepEqual(b.update([1, 0, 2], 0.5)[0].instances[0].model, model);
    assert.equal(a.update([1, 0, 2], 0.5)[0].revision, revision);
    const [next] = a.update([1, 0, 2], 2);
    assert.notEqual(next.revision, revision);
    const after = next.instances[0].model;
    assert.notDeepEqual(after, model);
    assert.deepEqual(after.slice(12), model.slice(12));
    a.update([1, 0, 2], 0.5);
    assert.deepEqual(after, model);
  } finally {
    a.destroy();
    b.destroy();
  }
});

test("Bad placements and interrupted uploads do not leak resources", () => {
  const plant: Plant = { kind: "fern", position: [0, 0, 0], height: 1 };
  const renderer = mock();
  const memory = new Memory();
  for (const bad of [
    { height: 0 },
    { height: NaN },
    { yaw: Infinity },
    { tint: [1, -1, 0] as const },
  ]) {
    assert.throws(
      () => createGrove(renderer, [plant, { ...plant, ...bad }], { memory }),
      RangeError,
    );
    assert.equal(renderer.items.size, 0);
  }
  assert.throws(() => createGrove(renderer, [plant], { detail: 0 }), RangeError);
  const broken = mock(1);
  assert.throws(() => createGrove(broken, [plant], { memory }), /budget/);
  assert.equal(broken.items.size, 0);
  assert.equal(memory.status().count, 0);
});

test("Hysteresis, equal-size swaps and post-disposal statistics", () => {
  const renderer = mock();
  const grove = createGrove(renderer, [
    { kind: "grass", position: [0, 0, 0], height: 0.6 },
    { kind: "grass", position: [9, 0, 0], height: 0.6 },
  ]);
  const [near] = grove.update([3.49, 0, 0]);
  const rev = near.revision;
  assert.equal(grove.update([3.55, 0, 0])[0].revision, rev);
  assert.equal(grove.stats.near, 1);
  grove.update([3.99, 0, 0]);
  assert.equal(grove.stats.near, 0);
  grove.update([3.56, 0, 0]);
  assert.equal(grove.stats.near, 0);
  const [a] = grove.update([0, 0, 0]);
  const before = a.revision;
  const [b] = grove.update([9, 0, 0]);
  assert.equal(a, b);
  assert.equal(b.instances.length, 1);
  assert.equal(b.instances[0].model[12], 9);
  assert.notEqual(b.revision, before);
  grove.destroy();
  assert.equal(grove.stats.triangles, 0);
  assert.equal(grove.stats.skipped, 0);
  assert.equal(grove.stats.atlasBytes, 0);
  assert.equal(b.instances.length, 0);
});

test("Wind does not churn distant instance buffers", () => {
  const grove = createGrove(mock(), [{ kind: "grass", position: [0, 0, 0], height: 0.45 }], {
    wind: 1,
  });
  const [far] = grove.update([0, 0, 24], 1);
  const before = far.revision;
  assert.equal(grove.update([0, 0, 24], 2)[0].revision, before);
  assert.equal(far.instances[0].model[4], 0);
  grove.update([0, 0, 1], 3);
  assert.notEqual(grove.batches[0].instances[0].model[4], 0);
  grove.update([0, 0, 24], 4);
  assert.equal(far.instances[0].model[4], 0);
  grove.destroy();
});
test("an empty forest accepts a budget but neither reserves memory nor uploads geometry", () => {
  const memory = new Memory();
  const renderer = mock();
  const field = createGrove(renderer, [], { memory });
  assert.deepEqual(field.update([0, 10, -12], 0.5), []);
  assert.equal(field.stats.plants, 0);
  assert.equal(renderer.items.size, 0);
  assert.equal(memory.status().count, 0);
  field.destroy();
  assert.equal(memory.status().denied, 0);
});
