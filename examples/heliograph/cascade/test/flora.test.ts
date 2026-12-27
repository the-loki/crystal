import assert from "node:assert/strict";
import { test } from "node:test";
import { cliffs } from "../falls.ts";
import { garden, plants, stand } from "../flora.ts";
import { cliffStones, rockFace } from "../ledge.ts";
import { foreshore } from "../shore.ts";
import { heightAt } from "./terrain.ts";

function cover() {
  const site = cliffs[0];
  return garden(
    site,
    foreshore(site, heightAt),
    cliffStones(site, heightAt),
    rockFace(site, heightAt),
  );
}
test("shore plants form layered tufts, fronds and pendant vines rooted in the actual bank", () => {
  const roots = cover();
  assert.deepEqual(cover(), roots);
  assert.ok(roots.length > 210 && roots.length < 1260);
  assert.ok(roots.some((r) => r.position[1] > 305));
  assert.ok(roots.filter((r) => r.position[1] < 1.4).length > 112);
  for (const root of roots) assert.ok(root.position[1] > -0.22);
  const templates = plants();
  assert.ok(templates.length >= 3 && templates.length < 7);
  for (const { vertices: v, indices } of templates) {
    assert.ok(v.every(Number.isFinite) && indices.every((i) => i < v.length / 12));
    assert.ok(indices.length > 65 && indices.length < 3200);
    let distance = Infinity,
      extent = 0;
    for (let i = 0; i < v.length; i += 12) {
      const r = Math.hypot(v[i], v[i + 1], v[i + 2]);
      distance = Math.min(distance, r);
      extent = Math.max(extent, r);
    }
    assert.ok(distance < 0.19 && extent > 1);
  }
});
test("gusts sway the tips on a deterministic clock, the roots stay put, distance empties the draw", () => {
  const roots = cover().filter((r) => r.position[1] < 1.4);
  const advance = stand(roots, "test");
  const eye = [-10816, 5, 7891] as const;
  const before = advance(eye, 4)
    .flat()
    .map((i) => i.model.slice());
  assert.ok(before.length > 90);
  const after = advance(eye, 5).flat();
  let moving = 0;
  for (const [i, row] of after.entries()) {
    assert.deepEqual(row.model.slice(12), before[i].slice(12));
    if (Math.abs(row.model[4] - before[i][4]) > 0.003) moving++;
  }
  assert.ok(moving > before.length * 0.45);
  assert.deepEqual(
    advance(eye, 4)
      .flat()
      .map((i) => i.model),
    before,
  );
  const close = advance(eye, 4, eye).flat();
  assert.ok(close.some((row, i) => Math.abs(row.model[4] - before[i][4]) > 0.04));
  assert.equal(advance([0, 1800, 0], 4).flat().length, 0);
});

test("distant species preserve scale with a small fraction of the full leaf triangles", () => {
  const close = plants(),
    far = plants(false);
  assert.equal(close.length, far.length);
  for (const [i, mesh] of far.entries()) {
    assert.ok(mesh.indices.length < close[i].indices.length * 0.24, "Missing leaf reduction");
    function extents(v: Float32Array) {
      let lo = 0,
        hi = 0;
      for (let k = 1; k < v.length; k += 12) {
        lo = Math.min(lo, v[k]);
        hi = Math.max(hi, v[k]);
      }
      return hi - lo;
    }
    const ratio = extents(mesh.vertices) / extents(close[i].vertices);
    assert.ok(ratio > 0.76 && ratio < 1.21, `Scale change in species ${i}: ${ratio}`);
  }
});

test("at a distance only proxies are emitted and the finest leaf count is bounded", () => {
  const roots = cover();
  const draw = stand(roots, "lod");
  const [near, far] = draw([-10816, 163, 7552], 17);
  assert.equal(near.length, 0);
  assert.ok(far.length > 10);
  const [fine, proxy] = draw([-10802, 5, 7886], 17);
  assert.ok(fine.length > 15 && fine.length < 230);
  const ids = [...fine, ...proxy].map((row) => row.motionId);
  assert.equal(new Set(ids).size, ids.length);
});

test("the distance flower retains a stalk between its low leaves and orange petals", () => {
  const { vertices, indices } = plants(false)[3];
  const height = (i: number) => vertices[12 * indices[i] + 1];
  let stalk = 0;
  for (let i = 0; i < indices.length; i += 3) {
    if (
      Math.min(height(i), height(i + 1), height(i + 2)) < 0.6 &&
      Math.max(height(i), height(i + 1), height(i + 2)) > 0.6
    )
      stalk++;
  }
  assert.ok(stalk >= 3);
});
