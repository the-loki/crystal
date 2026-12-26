import assert from "node:assert/strict";
import { test } from "node:test";
import { transformPoint, type Vec3 } from "@crystal/geometry";
import type { Batch, Material, Mesh, MeshData, Renderer } from "@crystal/renderer";
import { Memory } from "@crystal/resources";
import type { Library } from "@crystal/scenery";
import { createWild, wildSurfaceWGSL } from "../index.ts";

function stage(limit = Infinity) {
  const data = new Map<Mesh, MeshData>(),
    surfaces = new Map<Material, number>();
  const borrowed = new Map<Mesh, string>();
  const renderer: Pick<Renderer, "createMesh" | "createMaterial"> = {
    createMesh(d) {
      if (data.size === limit) throw Error("mesh budget");
      assert.ok(d.vertices.every(Number.isFinite));
      const mesh = {
        destroy() {
          data.delete(mesh);
        },
      };
      data.set(mesh, d);
      return mesh;
    },
    createMaterial({ variant = 0 } = {}) {
      assert.ok(variant >= 750 && variant < 800);
      const pbr = {
        masked: false,
        maskRevision: 0,
        invalidateMask() {},
        destroy() {
          surfaces.delete(pbr);
        },
      };
      surfaces.set(pbr, variant);
      return pbr;
    },
  };
  const art: Pick<Library, "surface" | "mesh"> = {
    surface(name, options) {
      assert.ok(["earth", "moss", "rocks"].includes(name));
      return { pbr: renderer.createMaterial(options), albedoMap: {} as GPUTextureView };
    },
    mesh(name, index = 0) {
      assert.ok(name === "rocks" || name === "rocks-far");
      assert.ok(index >= 0 && index < 6);
      const item = {
        destroy() {
          assert.fail("a shared GLB was destroyed by scenery");
        },
      };
      borrowed.set(item, name);
      return item;
    },
  };
  function geometry(batches: Batch[], variant: number) {
    const vertices: Vec3[] = [];
    for (const { mesh, pbr, instances } of batches) {
      if (!pbr || surfaces.get(pbr) !== variant) continue;
      const v = data.get(mesh)?.vertices;
      assert.ok(v);
      for (const { model } of instances)
        for (let i = 0; i < v.length; i += 12)
          vertices.push(transformPoint(model, [v[i], v[i + 1], v[i + 2]]));
    }
    return vertices;
  }
  return { data, renderer, art, surfaces, borrowed, geometry };
}

test("The lower reservoir spans the canyon at y=-21 under the temple", () => {
  const { art, renderer, data, surfaces, geometry } = stage();
  const memory = new Memory();
  const wild = createWild(renderer, art, { memory });
  wild.update([0, 2, -30], 0);
  assert.ok(wildSurfaceWGSL.includes("materialVariant"));
  const water = geometry(wild.batches, 750);
  assert.ok(water.length >= 4);
  assert.ok(water.every((p) => Math.abs(p[1] + 21) < 0.001));
  for (const sign of [-1, 1]) {
    assert.ok(water.some((p) => sign * p[0] > 70 && p[2] > 150));
    assert.ok(water.some((p) => sign * p[0] > 70 && p[2] < -60));
  }
  assert.ok(memory.usage().ram.used > 0);
  wild.destroy();
  wild.destroy();
  assert.equal(memory.status().count, 0);
  assert.equal(data.size, 0);
  assert.equal(surfaces.size, 0);
  assert.throws(() => wild.update([0, 0, 0], 0));
});
test("Waterfall splash rings and spray rise over the pool directly below the temple spillways", () => {
  const { renderer, art, surfaces } = stage();
  const wild = createWild(renderer, art);
  wild.update([0, 0, 0], 0);
  const foam = wild.batches.find((row) => row.pbr && surfaces.get(row.pbr) === 751);
  const mist = wild.batches.find((row) => row.pbr && surfaces.get(row.pbr) === 752);
  assert.ok(foam?.transparent && mist?.transparent);
  for (const row of [foam, mist]) {
    assert.equal(row.castShadow, false);
    for (const [x, z] of [
      [21, -4.1],
      [22, 29.9],
      [23.55, 46.3],
      [10.1, 76.5],
      [10.97, 24.72],
    ])
      for (const sign of [-1, 1]) {
        assert.ok(
          row.instances.some(
            ({ model: m }) =>
              Math.hypot(m[12] - sign * x, m[14] - z) < 0.24 && m[13] >= -21 && m[13] < -20,
          ),
        );
      }
  }
  wild.destroy();
});
test("A broken mountain skyline surrounds the ravine but leaves a notch behind the main spire", () => {
  const { renderer, art, geometry } = stage();
  const wild = createWild(renderer, art);
  const ridge = geometry(wild.batches, 753);
  const segments = new Set<number>();
  for (const [x, y, z] of ridge) {
    if (y > 57) segments.add(Math.floor((Math.atan2(x, z - 36) / Math.PI + 1) * 8));
    if (z > 110 && Math.abs(x) < 22) assert.ok(y < 45);
    assert.ok(Math.hypot(x, z - 35) > 73);
  }
  assert.ok(segments.size >= 8);
  assert.ok(ridge.some(([, y, z]) => y < -22 && z < -65));
  assert.ok(ridge.some(([, y, z]) => y < -22 && z > 150));
  wild.destroy();
});
test("Weathered walls rise on both shores and close the approach beyond the spawn camera", () => {
  const { renderer, art, geometry } = stage();
  const wild = createWild(renderer, art);
  const bank = geometry(wild.batches, 754);
  const occupied = new Set<number>();
  let rear = 0,
    low = 0;
  for (const [x, y, z] of bank) {
    if (y > 4 && Math.abs(x) < 15 && z < -48) rear++;
    if (z > -32 && z < 74) {
      assert.ok(Math.abs(x) > 26.1);
      if (y > 21) occupied.add(Math.floor((z + 32) / 27) * 2 + Number(x > 0));
      if (y < -22) low++;
    }
  }
  assert.ok(rear > 50 && low > 300 && occupied.size === 8);
  wild.destroy();
});
test("The cliff crown supports varied jungle growth and hanging vines on both slopes", () => {
  const { renderer, art } = stage();
  const wild = createWild(renderer, art);
  assert.equal(wild.plants.length, wild.stats.plants);
  for (const side of [-1, 1]) {
    const stand = wild.plants.filter((p) => p.position[0] * side > 27 && p.position[1] > 5);
    assert.ok(stand.filter((p) => p.kind === "banyan").length > 14);
    assert.ok(stand.filter((p) => p.kind === "palm").length > 16);
    assert.ok(stand.filter((p) => p.kind === "ivy").length > 38);
    assert.ok(stand.every((p) => Number.isFinite(p.height) && p.height > 0));
  }
  wild.destroy();
});
test("Stepped headlands stop outside both arenas and safely behind the spawn chase camera", () => {
  const { renderer, art, geometry } = stage();
  const wild = createWild(renderer, art);
  const ledges = geometry(wild.batches, 755);
  let entrance = 0,
    bridge = 0,
    rear = 0;
  for (const [x, y, z] of ledges) {
    if (y < -0.15) continue;
    assert.ok(
      (z < -32.15 || Math.abs(x) > 6.74) &&
        Math.hypot(x, z) > 16.27 &&
        Math.hypot(x, z - 54) > 20.27,
      JSON.stringify({ x, y, z }),
    );
    if (z < -32.15 && Math.abs(x) < 4) {
      if (z > -37.5) assert.ok(y < 1.11);
      rear++;
    }
    if (y > 1 && Math.abs(x) < 16 && z > -32 && z < -18) entrance++;
    if (y > 1 && Math.abs(x) < 19 && z > 18 && z < 32) bridge++;
  }
  assert.ok(entrance > 80 && bridge > 80 && rear > 80);
  wild.destroy();
});
test("The moss boulder pass leases six paired asset meshes and switches detail without duplicate instances", () => {
  const { renderer, art, borrowed } = stage();
  const wild = createWild(renderer, art);
  function select(p: Vec3) {
    wild.update(p, 2.47);
    const rocks = wild.batches.filter(({ mesh }) => borrowed.has(mesh));
    const near = rocks
      .filter(({ mesh }) => borrowed.get(mesh) === "rocks")
      .flatMap((r) => r.instances);
    const far = rocks
      .filter(({ mesh }) => borrowed.get(mesh) === "rocks-far")
      .flatMap((r) => r.instances);
    const picked = new Set([...near, ...far]);
    assert.equal(near.length + far.length, picked.size);
    assert.equal(wild.stats.nearRocks, near.length);
    assert.equal(wild.stats.farRocks, far.length);
    return { near, far, revision: rocks.map((r) => r.revision), picked };
  }
  const at = select([0, 2, -30]);
  assert.equal(borrowed.size, 12);
  assert.ok(at.near.length > 0 && at.far.length > at.near.length);
  assert.deepEqual(at.revision, select([0, 2, -30]).revision);
  const center = select([0, 3, 61]);
  assert.equal(center.near.length, 0);
  assert.ok(center.far.length > 0);
  const across = select([17, 3, 60]);
  assert.ok(across.near.length > 0 && across.near.every((i) => !at.near.includes(i)));
  assert.equal(select([955, 3, 521]).picked.size, 0);
  assert.deepEqual(select([0, 2, -30]).picked, at.picked);
  wild.destroy();
});
test("Large exposed stones sit in the upper terrain with their pivot embedded", () => {
  const { renderer, art, data, borrowed, surfaces } = stage();
  const wild = createWild(renderer, art);
  const earth = wild.batches.find((row) => row.pbr && surfaces.get(row.pbr) === 755);
  assert.ok(earth);
  const mesh = data.get(earth.mesh);
  assert.ok(mesh);
  const v = mesh.vertices;
  const ix = mesh.indices;
  function above(x: number, y: number, z: number) {
    for (let k = 0; k < ix.length; k += 3) {
      const a = ix[k] * 12,
        b = ix[k + 1] * 12,
        c = ix[k + 2] * 12;
      const i = v[b] - v[a],
        j = v[b + 2] - v[a + 2],
        u = v[c] - v[a],
        w = v[c + 2] - v[a + 2];
      const det = i * w - j * u;
      if (Math.abs(det) < 1e-8) continue;
      const r = ((x - v[a]) * w - (z - v[a + 2]) * u) / det;
      const s = ((z - v[a + 2]) * i - (x - v[a]) * j) / det;
      if (r < -0.001 || s < -0.001 || r + s > 1.001) continue;
      if (v[a + 1] * (1 - r - s) + v[b + 1] * r + v[c + 1] * s >= y + 0.037) return true;
    }
    return false;
  }
  const rocks = new Set<Float32Array>();
  for (const eye of [
    [-5, 2, -28],
    [5, 3, 22],
    [-14, 3, 56],
  ] as const) {
    wild.update(eye, 1);
    for (const { mesh, instances } of wild.batches)
      if (borrowed.has(mesh)) for (const i of instances) if (i.model[13] > 0.12) rocks.add(i.model);
  }
  for (const m of rocks)
    assert.ok(above(m[12], m[13], m[14]), JSON.stringify(Array.from(m.slice(12, 15))));
  assert.ok(rocks.size > 35);
  wild.destroy();
});
test("Buttress roots and lianas bridge weathered stone without entering player or camera space", () => {
  const { renderer, art, geometry } = stage();
  const wild = createWild(renderer, art);
  const roots = geometry(wild.batches, 757);
  assert.ok(roots.length > 3000);
  assert.ok(roots.some(([x, y, z]) => z < -36 && Math.abs(x) < 9 && y > 7));
  assert.ok(roots.some(([x, y, z]) => z > 17 && z < 32 && Math.abs(x) < 19 && y < -2.1));
  for (const [x, y, z] of roots) {
    if (y < -0.15 || y > 6.1) continue;
    assert.ok(
      (z < -36.3 || Math.abs(x) > 6.74) &&
        Math.hypot(x, z) > 16.24 &&
        Math.hypot(x, z - 54) > 20.24,
      JSON.stringify({ x, y, z }),
    );
  }
  wild.destroy();
});
test("Budget failure cleans up owned meshes only, and stats return to zero on disposal", () => {
  for (const threshold of [2, Infinity]) {
    const { art, renderer, data, surfaces } = stage(threshold);
    const memory = new Memory({ ram: 8 });
    assert.throws(
      () => createWild(renderer, art, { memory }),
      threshold === 2 ? /mesh budget/ : /Wild transforms/,
    );
    assert.equal(memory.status().count, 0);
    assert.equal(data.size, 0);
    assert.equal(surfaces.size, 0);
  }
  const { art, renderer } = stage();
  const memory = new Memory();
  const wild = createWild(renderer, art, { memory });
  wild.update([0, 2, -30], 0.2);
  assert.equal(memory.usage().ram.used, wild.stats.instances * 64);
  assert.equal(wild.stats.batches, wild.batches.length);
  assert.ok(wild.stats.batches <= 24 && wild.stats.bytes < 10 * 1024 ** 2);
  wild.destroy();
  assert.equal(memory.status().count, 0);
  assert.equal(wild.batches.length, 0);
  assert.equal(wild.plants.length, 0);
  assert.equal(wild.stats.nearRocks + wild.stats.farRocks, 0);
});

test("The two autumn crowns grow from wooden limbs above the courts, leaving the chase camera clear", () => {
  const { renderer, art, geometry } = stage();
  const wild = createWild(renderer, art);
  const wood = geometry(wild.batches, 757);
  const crowns = wild.plants.filter(
    (p) => p.kind === "shrub" && p.tint && p.tint[0] > 3 * p.tint[1],
  );
  const zones = new Set<string>();
  for (const {
    position: [x, y, z],
  } of crowns) {
    assert.ok(y > 6.45);
    assert.ok(
      wood.some(([a, b, c]) => Math.hypot(a - x, b - y, c - z) < 0.22),
      "detached crown",
    );
    if (x > 0 && z < 16) zones.add("court");
    if (x < 0 && z > 54) zones.add("sanctuary");
  }
  assert.deepEqual([...zones].sort(), ["court", "sanctuary"]);
  wild.destroy();
});

test("Creepers drape both faces of the far spillways above the outer coping", () => {
  const { renderer, art, geometry } = stage();
  const wild = createWild(renderer, art);
  const wood = geometry(wild.batches, 757);
  for (const side of [-1, 1]) {
    const lip = wood.filter(
      ([x, , z]) => x * side > 20.26 && x * side < 21.66 && z > 50.12 && z < 54.7,
    );
    assert.ok(lip.some(([, y]) => y > 9) && lip.some(([, y]) => y < 3.1));
  }
  wild.destroy();
});
