import assert from "node:assert/strict";
import { test } from "node:test";
import type { Vec3 } from "@crystal/geometry";
import { itinerary } from "../../survey/route.ts";
import { relicColliders, relicSites } from "../index.ts";
import { world } from "../yard.ts";
import { field, gap, heightAt } from "./field.ts";

test("the lift frames two distinct two-way approaches at the river mouth", () => {
  const hulls = relicColliders(heightAt);
  const [upper, lower] = relicSites;
  assert.equal(upper.id, "headgate");
  assert.equal(lower.id, "tailrace");
  assert.ok(upper.position[1] - lower.position[1] > 300);
  for (const {
    position: [x, y, z],
  } of [upper, lower]) {
    for (let i = -320; i <= 320; i += 4) {
      const u = x + i * Math.cos(0.249),
        v = z - i * Math.sin(0.249);
      assert.ok(y - Math.max(0, heightAt(u, v)) >= 35);
      assert.ok(gap(hulls, [u, y, v]) >= 35, "blocked lift approach");
    }
  }
  for (const y of [167, 605]) {
    const [x, , z] = lower.position;
    assert.equal(gap(hulls, [x, y, z]), 0, "missing raised gate");
  }
});

test("the survey path crosses the lift with at least 35 m clear of its buildings", () => {
  const hulls = relicColliders(heightAt);
  for (const { size, center } of hulls)
    assert.ok(size.every((v) => v > 0 && Number.isFinite(v)) && center.every(Number.isFinite));
  const path = itinerary[3].path;
  for (let i = 5; i < 10; i++) {
    const a = path[i],
      b = path[i + 1];
    for (let j = 0; j <= 384; j++) {
      const at = (k: number) => a[k] + ((b[k] - a[k]) * j) / 384;
      const p: Vec3 = [at(0), at(1), at(2)];
      assert.ok(gap(hulls, p) >= 35, JSON.stringify(p));
    }
  }
});

test("approaching the relic streams its shell and rigging and leaves no geometry behind", () => {
  const { city, meshes, paints } = field();
  const eye = relicSites[0].position;
  const view = (p: Vec3) => city.update(p, 9, 0, eye, 0);
  const far: Vec3 = [14280, 2340, -12522];
  assert.equal(meshes.size, 0);
  assert.equal(view(far).length, 0);
  const count = view([4468, 632, 2310]).length;
  assert.ok(count > 0);
  assert.ok(view(eye).length > count);
  const n = meshes.size;
  assert.ok(view(eye).length >= n);
  assert.equal(n, meshes.size);
  assert.equal(view(far).length, 0);
  assert.equal(meshes.size + paints.size, 0);
  view(eye);
  city.destroy();
  city.destroy();
  assert.equal(meshes.size + paints.size, 0);
  assert.throws(() => view(eye));
});
test("a failed first upload releases the partially constructed district", () => {
  const { city, meshes, paints } = field(1);
  const eye = relicSites[0].position;
  assert.throws(() => city.update(eye, 7, 1, eye, 0), /mesh budget/);
  assert.equal(meshes.size + paints.size, 0);
  city.destroy();
});

test("cable wheels rock about fixed bearings and replay a seek without retaining hidden state", () => {
  const { city } = field();
  try {
    const eye = relicSites[0].position;
    function transforms(t: number) {
      return city
        .update(eye, t, 0.8, eye, 0)
        .flatMap((row) => row.instances.map((s) => Array.from(s.model)));
    }
    const start = transforms(3.71),
      end = transforms(12.56);
    const moving = start.filter(
      (m, i) => m[1] !== end[i][1] && m.slice(12).every((p, k) => p === end[i][k + 12]),
    );
    assert.ok(moving.length >= 4);
    assert.deepEqual(transforms(3.71), start);
  } finally {
    city.destroy();
  }
});

test("the cantilever shoulders and station masters' box block approach from above", () => {
  const hulls = relicColliders(heightAt);
  for (const p of [
    [164, 513, -145],
    [-54, 526, 132],
    [239, 564, -100],
    [51, 777, -256],
  ] as const)
    assert.equal(gap(hulls, world(p[0], p[1], p[2])), 0, JSON.stringify(p));
});

test("the wheel finish turns with the spokes instead of sampling the canyon wall", () => {
  const { city, meshes, paints } = field();
  try {
    const at = relicSites[0].position;
    const wheel = city
      .update(at, 9, 0.93, at, 0.36)
      .find((r) => r.pbr && paints.get(r.pbr) === 2101);
    assert.ok(wheel);
    const data = meshes.get(wheel.mesh);
    assert.ok(data);
    const v = data.vertices;
    // The same point on adjacent plates uses the same metre-scale coordinates.
    const seen = new Map<string, string>();
    let width = 0,
      height = 0;
    for (let i = 0; i < v.length; i += 12) {
      const key = v.slice(i, i + 3).join();
      const uv = v.slice(i + 6, i + 8).join();
      if (seen.has(key)) assert.equal(seen.get(key), uv);
      seen.set(key, uv);
      width = Math.max(width, v[i + 6]);
      height = Math.max(height, v[i + 7]);
    }
    assert.ok(width > 81 && height > 81);
  } finally {
    city.destroy();
  }
});

test("the terraced ward leaves a second straight flight between the northern houses", () => {
  const hulls = relicColliders(heightAt);
  let density = 0;
  for (let u = 550; u <= 1170; u += 5) {
    const route = world(u, 452, -434);
    assert.ok(route[1] - heightAt(route[0], route[2]) > 35);
    assert.ok(gap(hulls, route) >= 35, "blocked northern approach");
    for (const v of [-553, -298]) {
      const [x, , z] = world(u, 0, v);
      if (!gap(hulls, [x, heightAt(x, z) + 34, z])) density++;
    }
  }
  assert.ok(density > 77, "the former worker district needs houses along both edges");
});
