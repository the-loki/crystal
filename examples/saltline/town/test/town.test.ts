import assert from "node:assert/strict";
import { test } from "node:test";
import { trackPosition } from "../../road.ts";
import { terrace } from "../terrain.ts";

test("Hill shelves join road shoulders and descend towards the harbor", () => {
  for (const d of [-100, 27, 192, 686, 967.5, 1693, 1952, 2103]) {
    for (const lane of [-10, -3, 0, 10]) assert.equal(terrace(d, lane), trackPosition(d, lane)[1]);
    assert.ok(Math.abs(terrace(d, -30) - terrace(d, -10) + 1) < 1e-9);
    for (let n = 0; n < 8; n++) {
      const u = 14 + n * 16;
      assert.ok(terrace(d, u + 10) - terrace(d, u) < 0.27);
      assert.ok(terrace(d, u + 16) - terrace(d, u) > 7);
    }
    for (let lane = 10; lane < 164; lane += 0.25) {
      const rise = terrace(d, lane + 0.25) - terrace(d, lane);
      assert.ok(rise >= 0 && rise <= 1, "Invalid retaining slope");
    }
  }
});

import { distanceToRoad } from "../../road.ts";
import { type Parcel, survey } from "../plan.ts";

function overlap(a: Parcel, b: Parcel) {
  const [dx, dz] = [b.position[0] - a.position[0], b.position[2] - a.position[2]];
  if (dx * dx + dz * dz > 800) return false;
  for (const item of [a, b]) {
    const angle = item.yaw;
    const size = (site: Parcel, k: number) =>
      Math.abs(Math.cos(site.yaw - angle + k)) * site.width +
      Math.abs(Math.sin(site.yaw - angle + k)) * site.depth;
    if (2 * Math.abs(dx * Math.cos(angle) - dz * Math.sin(angle)) >= size(a, 0) + size(b, 0))
      return false;
    if (
      2 * Math.abs(dx * Math.sin(angle) + dz * Math.cos(angle)) >=
      size(a, Math.PI / 2) + size(b, Math.PI / 2)
    )
      return false;
  }
  return true;
}

test("Three dense neighborhoods follow road grade and leave the harbor view open", () => {
  const { parcels, plants } = survey();
  assert.deepEqual(survey(), { parcels, plants });
  assert.ok(parcels.length > 375);
  assert.ok(plants.length > 200);
  assert.equal(parcels.filter((p) => p.type === "church").length, 1);
  assert.equal(parcels.filter((p) => p.type === "tower").length, 1);
  for (const [region, start, end, cap] of [
    [0, -60, 206, 160],
    [1, 858, 1120, 155],
    [2, 1430, 1990, 135],
  ]) {
    const list = parcels.filter((p) => p.region === region);
    assert.ok(list.length > 70);
    assert.ok(list.some((p) => p.lane >= cap - 22));
    assert.ok(list.some((p) => p.lane < 0));
    for (const p of list) {
      assert.ok(p.d >= start && p.d <= end && p.lane <= cap);
      const [x, , z] = trackPosition(p.d, Math.min(119, p.lane));
      assert.ok(Math.abs(p.position[0] - x - Math.max(0, p.lane - 119)) < 1e-6);
      assert.ok(Math.abs(p.position[2] - z) < 1e-6);
      assert.ok(Math.abs(p.position[1] - terrace(p.d, p.lane)) < 1.22);
      assert.ok(Math.abs(p.lane) - p.depth / 2 > 12.4);
      if (p.lane < 0) assert.ok(["bar", "deck"].includes(p.type));
    }
    for (const [i, a] of list.entries())
      for (const b of list.slice(i + 1)) {
        if (overlap(a, b)) assert.fail(`Overlapping plots ${a.d}/${a.lane} and ${b.d}/${b.lane}`);
      }
  }
});

import type { MaterialOptions, MeshData } from "@crystal/renderer";
import { Memory } from "@crystal/resources";
import { createTown, townSurfaceWGSL } from "../index.ts";

function mock(stop = -1) {
  const variants: number[] = [];
  const meshes: MeshData[] = [];
  const triangles = new Map<unknown, number>();
  const active = new Set<unknown>();
  function keep() {
    const item = {
      destroy() {
        active.delete(item);
      },
    };
    active.add(item);
    return item;
  }
  return {
    active,
    meshes,
    triangles,
    variants,
    createMaterial({ variant = 0 }: MaterialOptions = {}) {
      variants.push(variant);
      return { ...keep(), masked: false, maskRevision: 0, invalidateMask() {} };
    },
    createMesh(data: MeshData) {
      if (meshes.length === stop) throw Error("No more room");
      meshes.push(data);
      const mesh = keep();
      triangles.set(mesh, data.indices.length / 3);
      return mesh;
    },
  };
}

test("Camera cuts select shared geometry, retain the bell tower and release all resources", () => {
  const renderer = mock(),
    memory = new Memory();
  const town = createTown(renderer, { memory });
  assert.ok(renderer.variants.every((x) => x >= 600 && x < 650));
  assert.match(townSurfaceWGSL, /materialVariant/);
  assert.ok(town.plants.length >= 250);
  assert.ok(memory.status().ram.used > 0);
  assert.ok(renderer.meshes.length < 64);
  const facades = town.reflections.flatMap((b) => b.instances);
  assert.equal(facades.length, town.stats.buildings);
  assert.ok(new Set(facades).size === facades.length);
  assert.ok(town.reflections.length < 16);
  let reflected = 0;
  for (const { mesh, instances } of town.reflections) {
    const count = renderer.triangles.get(mesh);
    assert.ok(count);
    reflected += count * instances.length;
  }
  assert.ok(reflected < 120000, `Town meshes for 128px reflections cost ${reflected} triangles`);
  for (const { vertices, indices } of renderer.meshes) {
    assert.ok(
      indices.length > 0 &&
        indices.length % 3 === 0 &&
        indices.every((i) => i < vertices.length / 12),
    );
    assert.ok(vertices.every(Number.isFinite));
    for (let i = 0; i < vertices.length; i += 12)
      assert.ok(Math.abs(Math.hypot(vertices[i + 3], vertices[i + 4], vertices[i + 5]) - 1) < 1e-5);
  }
  for (const d of [6, 180, 652, 914, 984, 1051, 1460, 1662, 1840]) {
    const p = trackPosition(d, 1, 2);
    town.update(p);
    const stats = town.stats;
    assert.equal(stats.buildings, survey().parcels.length);
    assert.ok(stats.triangles > 0);
    assert.ok(stats.batches > 0 && stats.batches < 64);
    if (d === 652) assert.equal(stats.landmarks, 2);
    else assert.ok(stats.near > 0);
    assert.equal(stats.near + stats.mid + stats.far + stats.skipped, stats.buildings);
    assert.ok(town.batches.every((b) => b.instances.length > 0));
    const shared = new Set(facades);
    assert.equal(
      town.batches.flatMap((b) => b.instances).filter((i) => shared.has(i)).length,
      stats.buildings - stats.skipped,
    );
    const batches = town.batches.slice();
    const ids = batches.map((b) => b.revision);
    town.update([...p]);
    assert.deepEqual(
      town.batches.map((b) => b.revision),
      ids,
    );
    assert.ok(town.batches.every((b, i) => b === batches[i]));
  }
  town.destroy();
  town.destroy();
  assert.equal(memory.status().count, 0);
  assert.equal(renderer.active.size, 0);
  assert.equal(town.batches.length, 0);
  assert.equal(town.reflections.length, 0);
  assert.throws(() => town.update([0, 0, 0]), /destroyed/);
});

test("Partial construction returns renderer handles and memory", () => {
  const renderer = mock(4);
  const memory = new Memory();
  assert.throws(() => createTown(renderer, { memory }), /room/);
  assert.equal(memory.status().count, 0);
  assert.equal(renderer.active.size, 0);
});

import { station } from "../../road.ts";
import { streets } from "../streets.ts";

test("The church stairs rise above the bank and the belfry faces the bridge", () => {
  const tower = survey().parcels.find((p) => p.type === "tower");
  assert.ok(tower && tower.lane < 23 && tower.scale >= 1.15);
  const { vertices } = streets(1);
  let treads = 0;
  for (let i = 0; i < vertices.length; i += 48) {
    const point = (j: number) =>
      [vertices[i + j * 12], vertices[i + j * 12 + 1], vertices[i + j * 12 + 2]] as const;
    const a = point(0),
      b = point(1);
    if (Math.abs(a[2] - b[2]) < 7 || vertices[i + 4] < 0.8) continue;
    for (const v of [a, b, point(2), point(3)]) {
      const d = station(v),
        l = distanceToRoad(v, d);
      assert.ok(v[1] >= terrace(d, l) - 0.012, `Buried tread at ${d} ${l}`);
    }
    treads++;
  }
  assert.ok(treads >= 36);
});

import { tag } from "../build.ts";
import { architecture } from "../houses.ts";

test("Harbor cafe side windows face arriving drivers and plaza water stays above the paving", () => {
  const { vertices: v } = architecture("bar", 0);
  const flanks = new Set<number>();
  for (let i = 0; i < v.length; i += 12) {
    if (Math.floor(v[i + 6]) === tag.glass && Math.abs(v[i + 3]) > 0.9)
      flanks.add(Math.sign(v[i + 3]));
  }
  assert.equal(flanks.size, 2);
  const { vertices } = streets(1);
  let surface = 0,
    peak = 0;
  for (let i = 0; i < vertices.length; i += 12) {
    if (Math.floor(vertices[i + 6]) !== tag.water) continue;
    const p = [vertices[i], vertices[i + 1], vertices[i + 2]] as const;
    const d = station(p),
      lane = distanceToRoad(p, d);
    assert.ok(lane > 14 && lane < 22 && d > 1003 && d < 1012);
    const h = p[1] - terrace(d, lane);
    assert.ok(h > 0.23);
    if (vertices[i + 4] > 0.95) surface++;
    peak = Math.max(peak, h);
  }
  assert.ok(surface > 30 && peak > 2);
});

test("The upper square carries a trailing garden above both wings of the staircase", () => {
  const hanging = survey().plants.filter((p) => {
    const d = station(p.position);
    const lane = distanceToRoad(p.position, d);
    return p.kind === "ivy" && d > 954 && d < 1020 && lane > 23 && lane < 24.35;
  });
  for (const sign of [-1, 1]) {
    const vines = hanging.filter((p) => sign * (station(p.position) - 990) > 6);
    assert.ok(vines.length >= 12);
    for (const p of vines) {
      const d = station(p.position);
      const h = p.position[1] - terrace(d, 24.35);
      assert.ok(h > 7.28 && h - p.height > 3.3);
    }
  }
});

test("Hotel pergolas keep a shaded roof silhouette outside close range", () => {
  for (const level of [0, 1] as const) {
    const { vertices, indices } = architecture("hotel", level);
    let trellis = 0;
    for (let i = 0; i < vertices.length; i += 12) {
      if (vertices[i + 1] > 3.17 * 5 + 3.176 && Math.floor(vertices[i + 6]) === tag.wood) trellis++;
    }
    assert.ok(trellis > 15);
    if (level === 1) assert.ok(indices.length < 3 * 3600);
  }
});

test("Flat roof parapets meet without overlapping horizontal faces", () => {
  for (const type of ["loggia", "hotel", "villa"] as const) {
    for (const level of [0, 1, 2] as const) {
      const { vertices: v } = architecture(type, level);
      const tops: number[] = [];
      for (let i = 0; i < v.length; i += 48) {
        if (v[i + 4] < 0.999 || Math.floor(v[i + 6]) !== tag.plaster) continue;
        for (const j of tops) {
          if (v[i + 1] !== v[j + 1]) continue;
          const x = Math.min(v[i + 12], v[j + 12]) - Math.max(v[i], v[j]);
          const z = Math.min(v[i + 2], v[j + 2]) - Math.max(v[i + 26], v[j + 26]);
          assert.ok(x <= 0 || z <= 0, `${type} LOD ${level} parapet overlaps by ${x * z} m²`);
        }
        tops.push(i);
      }
      assert.ok(tops.length >= 4);
    }
  }
});
