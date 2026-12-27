import assert from "node:assert/strict";
import { test } from "node:test";
import { assertDistinctFaces } from "../../test/faces.ts";
import { relicColliders, relicSites } from "../index.ts";
import { blocks } from "../plots.ts";
import { world } from "../yard.ts";
import { field, gap, heightAt } from "./field.ts";

test("adjoining high street parcels leave clearance between the projecting floor slabs", () => {
  const lots = blocks(heightAt);
  for (const [i, a] of lots.entries())
    for (const b of lots.slice(0, i)) {
      const dx = Math.abs(a.u - b.u) - (a.w + b.w) * 0.5;
      const dz = Math.abs(a.v - b.v) - (a.d + b.d) * 0.5;
      assert.ok(Math.max(dx, dz) > 5, `intersecting lots at ${a.u}, ${a.v} and ${b.u}, ${b.v}`);
    }
});
test("front and side glazing return at different heights", () => {
  const { city, meshes, paints } = field();
  try {
    const eye = relicSites[2].position;
    const storey = city
      .update(eye, 12, 1, eye, 0)
      .find((r) => r.pbr && paints.get(r.pbr) === 2103 && r.instances.length > 500);
    assert.ok(storey);
    const mesh = meshes.get(storey.mesh);
    assert.ok(mesh);
    assertDistinctFaces(mesh, 1, "all");
  } finally {
    city.destroy();
  }
});

test("the transfer station separates the incline and the crown above the high street", () => {
  const hulls = relicColliders(heightAt);
  for (const y of [350, 503]) assert.equal(gap(hulls, world(788, y, -433)), 0);
  for (let u = 580; u <= 1070; u += 5)
    for (const y of [411, 452]) {
      assert.ok(
        gap(hulls, world(u, y, -434)) >= 35,
        "the former lift has obstructed the upper street",
      );
    }
  for (const z of [-346, -516]) assert.equal(gap(hulls, world(788, 465, z)), 0);
});
test("the incline rails run under a covered platform and stop in a cutting", () => {
  const hulls = relicColliders(heightAt);
  const block = (x: number, y: number, z: number) => gap(hulls, world(x, y, z));
  assert.ok(block(788, 362, -434) > 4.75);
  assert.equal(block(788, 372, -434), 0);
  assert.equal(block(788, 514, -431), 0);
  assert.equal(block(492, 412, -434), 0);
  assert.equal(block(742, 360, -429), 0);
});
test("the high ward leaves an approach to a third contract beacon", () => {
  const hulls = relicColliders(heightAt);
  const target = relicSites[2];
  assert.equal(target.id, "skywalk");
  assert.deepEqual(target.position, world(788, 455, -434));
  for (let u = 468; u <= 1108; u += 2) {
    const p = world(u, 455, -434);
    assert.ok(gap(hulls, p) >= 35, "blocked ward beacon");
    assert.ok(455 - heightAt(p[0], p[2]) >= 35);
  }
});
test("stripped upper floors leave their stair cores standing and outer corner open", () => {
  const hulls = relicColliders(heightAt);
  const top = 76 * 5.24;
  assert.equal(gap(hulls, world(883, top + 21, -323)), 0);
  assert.equal(gap(hulls, world(904, top + 9, -331)), 0);
  assert.ok(gap(hulls, world(912, top + 26, -305)) > 10);
});
test("the water tanks on the amber tower obstruct an approach above the roof", () => {
  const hulls = relicColliders(heightAt);
  assert.equal(gap(hulls, world(800, 493, -320)), 0);
});

test("the upper street streams recessed dwellings and projecting shades on both banks", () => {
  const { city, meshes, paints } = field();
  try {
    const eye = relicSites[2].position;
    const rows = city.update(eye, 12, 1, eye, 0);
    const shades = rows.filter((row) => row.pbr && paints.get(row.pbr) === 2111);
    assert.ok(shades.length > 0);
    const banks = new Set<number>();
    for (const row of shades) {
      const mesh = meshes.get(row.mesh);
      assert.ok(mesh);
      for (const { model } of row.instances) {
        banks.add(Math.sign(model[10]));
        for (let i = 0; i < mesh.vertices.length; i += 12) {
          const depth = mesh.vertices[i + 2];
          assert.ok(depth < 6, "awnings overhang the nearby lane");
        }
      }
    }
    assert.equal(banks.size, 2);
    city.update(world(3860, 520, -510), 13, 1, eye, 1);
    for (const row of shades) assert.ok(!meshes.has(row.mesh));
  } finally {
    city.destroy();
  }
});
