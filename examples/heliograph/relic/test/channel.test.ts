import assert from "node:assert/strict";
import { test } from "node:test";
import { relicColliders } from "../index.ts";
import { world } from "../placement.ts";
import { field, gap, heightAt } from "./field.ts";

test("the flight from the morning pump house to the braking zone stays open", () => {
  const hulls = relicColliders(heightAt);
  for (let u = -405; u <= 1015; u += 2) {
    const p = world(u, 56, 67);
    assert.ok(gap(hulls, p) > 40, "barrier on the braking run");
    assert.ok(heightAt(p[0], p[2]) < 16);
  }
  for (const x of [-98, 1, 113, 197]) {
    for (const z of [20, 126]) assert.equal(gap(hulls, world(x, 17, z)), 0);
  }
});

test("the sheet piles meet the river on both banks and do not enter the approach", () => {
  const { city, meshes, paints } = field();
  try {
    const p = world(61, 56, 67);
    const row = city.update(p, 2, 0, p, 0).find((r) => r.pbr && paints.get(r.pbr) === 2118);
    assert.ok(row);
    const v = meshes.get(row.mesh)?.vertices;
    assert.ok(v);
    const banks = new Set<number>();
    for (let i = 0; i < v.length; i += 12) {
      const y = v[i + 1],
        z = v[i + 2];
      assert.ok(
        Math.hypot(Math.max(0, Math.abs(z - 69.5) - 2.5), y - 56) > 40,
        "inward projection",
      );
      if (y < 0 && Math.abs(z - 73) < 55) banks.add(Math.sign(z - 73));
    }
    assert.equal(banks.size, 2);
  } finally {
    city.destroy();
  }
});

test("the open discharge pipes reach the water and move independently of capture lighting", () => {
  const { city, meshes, paints } = field();
  try {
    const eye = world(125, 45, 71);
    function drains(t: number) {
      const r = city
        .update(eye, t, 0, eye, 0.3)
        .find((row) => row.pbr && paints.get(row.pbr) === 2119);
      assert.ok(r);
      const mesh = meshes.get(r.mesh);
      assert.ok(mesh);
      const v = mesh.vertices;
      let water = 0,
        source = 0;
      for (let i = 0; i < v.length; i += 12) {
        const u = v[i],
          y = v[i + 1],
          z = v[i + 2];
        assert.ok(Math.hypot(z - 67, y - 56) > 40);
        const [x, , a] = world(u, y, z);
        if (y <= 0 && heightAt(x, a) < 0) water++;
        if (y > 17) source++;
      }
      assert.ok(source && water);
      assert.equal(r.instances[0].emissive, undefined);
      return r.instances[0].parameter;
    }
    const at = drains(18);
    assert.notEqual(at, drains(19));
    assert.equal(at, drains(18));
  } finally {
    city.destroy();
  }
});

test("the maintenance balconies pass above the wet deck without entering the chase corridor", () => {
  const { city, meshes, paints } = field();
  try {
    const p = world(66, 56, 67);
    const row = city.update(p, 5, 1, p, 0).find((r) => r.pbr && paints.get(r.pbr) === 2118);
    assert.ok(row);
    const mesh = meshes.get(row.mesh);
    assert.ok(mesh);
    const banks = new Set<number>();
    const v = mesh.vertices;
    for (let i = 0; i < v.length; i += 12) {
      if (v[i + 1] < 54 || v[i + 1] > 93) continue;
      const bank = v[i + 2] - 73;
      assert.ok(Math.abs(bank) > 49);
      if (Math.abs(bank) < 56) banks.add(Math.sign(bank));
    }
    assert.equal(banks.size, 2);
    assert.ok(mesh.indices.length < 25000 * 3);
    const far = world(1500, 230, 68);
    assert.ok(!city.update(far, 5, 1, p, 0).some((r) => r.pbr && paints.get(r.pbr) === 2118));
  } finally {
    city.destroy();
  }
});
