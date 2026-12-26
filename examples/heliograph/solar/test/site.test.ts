import assert from "node:assert/strict";
import { test } from "node:test";
import { transformPoint, type Vec3 } from "@crystal/geometry";
import type { Batch, Material, Mesh, MeshData, Renderer } from "@crystal/renderer";
import { createSolar, solarSite } from "../index.ts";

const approach: Vec3 = [1200, 470, -6910];
function lab(limit = Infinity) {
  const data = new Map<Mesh, MeshData>(),
    types = new Map<Material, number>();
  const renderer: Pick<Renderer, "createMesh" | "createMaterial"> = {
    createMesh(values) {
      if (data.size === limit) throw Error("mesh budget");
      assert.ok(values.vertices.every(Number.isFinite));
      const mesh = {
        destroy() {
          data.delete(mesh);
        },
      };
      data.set(mesh, values);
      return mesh;
    },
    createMaterial({ variant = 0 } = {}) {
      assert.ok(variant >= 1400 && variant < 1500);
      const material = {
        masked: false,
        maskRevision: 0,
        invalidateMask() {},
        destroy() {
          types.delete(material);
        },
      };
      types.set(material, variant);
      return material;
    },
  };
  function inspect(row: Batch, point: (p: Vec3) => void) {
    const part = data.get(row.mesh);
    assert.ok(part);
    const v = part.vertices;
    for (const { model } of row.instances)
      for (let i = 0; i < v.length; i += 12)
        point(transformPoint(model, [v[i], v[i + 1], v[i + 2]]));
  }
  return { renderer, data, types, inspect };
}

test("A low pass through the coronagraph clears its open aperture and exposed control deck", () => {
  const { renderer, inspect } = lab();
  const station = createSolar(renderer, () => 180);
  assert.deepEqual(solarSite, [1200, 252, -8360]);
  for (const phase of [0, 0.45, 1]) {
    let highest = -Infinity,
      pad = -Infinity;
    for (const batch of station.update(approach, 30, phase, phase))
      inspect(batch, ([x, y, z]) => {
        highest = Math.max(highest, y);
        if (Math.hypot(x - solarSite[0], z - solarSite[2]) < 42) pad = Math.max(pad, y);
        if (Math.abs(z + 8750) < 250) assert.ok(Math.hypot(x - 1200, y - 548) > 57);
      });
    assert.ok(highest > 670 && highest < 800);
    assert.equal(pad, solarSite[1]);
  }
  station.destroy();
});

test("Tracking aligns the aperture with the sun and can be rewound with no transform drift", () => {
  const { renderer } = lab();
  const station = createSolar(renderer, () => 180);
  const sample = (a: number) => station.update(approach, 10, a, 0);
  const crown = sample(0).find((row) =>
    row.instances.some(
      ({ model }) => model[12] === 1200 && model[13] === 548 && model[14] === -8750,
    ),
  );
  assert.ok(crown);
  const model = crown.instances[0].model,
    parked = model.slice();
  sample(1);
  const sun = [0.12, 0.24, -1],
    length = Math.hypot(...sun);
  for (const [i, v] of sun.entries()) assert.ok(Math.abs(model[i + 8] + v / length) < 1e-5);
  assert.notDeepEqual(model, parked);
  const revision = crown.revision;
  sample(1);
  assert.equal(crown.revision, revision);
  sample(0);
  assert.deepEqual(model, parked);
  station.destroy();
});

test("Destroying the station or aborting its assembly releases every owned mesh and material", () => {
  for (const limit of [2, Infinity]) {
    const { renderer, data, types } = lab(limit);
    if (limit === Infinity) {
      const station = createSolar(renderer, () => 180);
      station.destroy();
      station.destroy();
      assert.throws(() => station.update(approach, 0, 0, 0), /destroyed/);
    } else assert.throws(() => createSolar(renderer, () => 180), /mesh budget/);
    assert.equal(data.size + types.size, 0);
  }
});

test("An elevated transfer gallery spans the forks above a clear northbound service lane", () => {
  const { renderer, inspect } = lab();
  const station = createSolar(renderer, () => 180);
  const stations = new Set<number>();
  let east = 0,
    west = 0;
  for (const row of station.update(approach, 0, 1, 0)) {
    inspect(row, ([x, y, z]) => {
      if (Math.abs(z + 8750) > 240) return;
      const u = x - 1200;
      if (Math.abs(u) < 126 && y > 275 && y < 339) stations.add(Math.floor(u / 24));
      if (Math.abs(u) < 24) assert.ok(y > 267 || y < 191);
      if (u > 196) east = Math.max(east, y);
      if (u < -196) west = Math.max(west, y);
    });
  }
  assert.ok(stations.size >= 10);
  assert.ok(Math.max(east, west) > 644 && Math.abs(east - west) > 43);
  station.destroy();
});

test("The shutter leaves withdraw from the optical path and deploy in sequence at totality", () => {
  const { renderer } = lab(),
    station = createSolar(renderer, () => 180);
  const leaves = station
    .update(approach, 42, 1, 0)
    .find(
      (row) => row.instances.length === 18 && row.instances.every(({ model }) => model[13] > 393),
    );
  assert.ok(leaves);
  const radii = () =>
    leaves.instances.map(({ model: m }) => Math.hypot(m[12] - 1200, m[13] - 548, m[14] + 8750));
  const open = radii();
  station.update(approach, 42, 1, 0.8);
  const mid = radii();
  station.update(approach, 42, 1, 1);
  const closed = radii();
  assert.ok(Math.max(...mid) - Math.min(...mid) > 7);
  assert.ok(closed.every((r, i) => r + 15 < open[i] && r > 84));
  station.update(approach, 42, 1, 0);
  assert.deepEqual(radii(), open);
  station.destroy();
});
