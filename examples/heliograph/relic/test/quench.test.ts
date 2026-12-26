import assert from "node:assert/strict";
import { test } from "node:test";
import { relicColliders } from "../index.ts";
import { world } from "../yard.ts";
import { field, gap, heightAt } from "./field.ts";

test("the cooling shells enclose a shaft and permit a dive through the ruptured wall", () => {
  const hulls = relicColliders(heightAt);
  for (const [x, y, z, r] of [
    [257, 756, 704, 83],
    [462, 548, 330, 63],
  ]) {
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      if (z === 330 && i === 7) continue;
      assert.ok(gap(hulls, world(x + r * Math.cos(a), y, z + r * Math.sin(a))) < 5);
    }
    assert.ok(gap(hulls, world(x, y, z)) > 50);
  }
  for (let i = 0; i <= 190; i += 2)
    assert.ok(gap(hulls, world(462 + i * Math.SQRT1_2, 568, 330 - i * Math.SQRT1_2)) > 35);
  assert.equal(gap(hulls, world(462, 301, 330)), 0);
});
test("looking down a cooling shaft sees the horizontal rim of the shell", () => {
  const { city, meshes, paints } = field();
  try {
    const eye = world(257, 932, 704);
    const row = city.update(eye, 18, 1, eye, 0).find((r) => r.pbr && paints.get(r.pbr) === 2104);
    assert.ok(row);
    const v = meshes.get(row.mesh)?.vertices;
    assert.ok(v);
    let rim = 0;
    for (let i = 0; i < v.length; i += 12) if (v[i + 1] === 860 && v[i + 4] > 0.98) rim++;
    assert.ok(rim > 128, `only ${rim} upward vertices`);
  } finally {
    city.destroy();
  }
});
test("a windmilling impeller and a seized one remain inside their catch basins", () => {
  const hulls = relicColliders(heightAt);
  const { city, meshes, paints } = field();
  try {
    const eye = world(257, 697, 704);
    const impellers = (t: number) => {
      const row = city.update(eye, t, 0.8, eye, 0).find((r) => r.pbr && paints.get(r.pbr) === 2106);
      assert.ok(row && meshes.get(row.mesh));
      return row.instances.map((i) => Array.from(i.model));
    };
    const start = impellers(7.24),
      end = impellers(12.6);
    assert.equal(start.length, 2);
    assert.notDeepEqual(start[0], end[0]);
    assert.deepEqual(start[1], end[1]);
    for (const m of start) assert.equal(gap(hulls, [m[12], m[13], m[14]]), 0);
    assert.deepEqual(start, impellers(7.24));
  } finally {
    city.destroy();
  }
});
test("the pressure mains span an open 250 m crossing above the switch yard", () => {
  const hulls = relicColliders(heightAt);
  for (const p of [
    [729, 28, 171],
    [695, 99, 372],
    [674, 273, 512],
    [607, 292, 483],
    [449, 424, 692],
  ]) {
    assert.equal(gap(hulls, world(p[0], p[1], p[2])), 0, JSON.stringify(p));
  }
  for (let v = 400; v <= 650; v += 2)
    assert.ok(gap(hulls, world(607, 204, v)) > 35, `blocked at ${v}`);
});
test("the saw-tooth roofs, intake shields and surge drum have approach volumes", () => {
  const hulls = relicColliders(heightAt);
  for (const p of [
    [720, 163, 373],
    [704, 46, 154],
    [760, 179, 605],
    [728, 115, 298],
  ]) {
    assert.equal(gap(hulls, world(p[0], p[1], p[2])), 0, JSON.stringify(p));
  }
});
