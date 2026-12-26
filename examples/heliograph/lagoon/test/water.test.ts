import assert from "node:assert/strict";
import test from "node:test";
import { bed, Wake } from "../water.ts";

test("one continuous sea plane covers the lake, rivers and the flight horizon", () => {
  const { vertices, indices } = bed((x, z) => 0.002 * x + Math.sin(z * 0.02));
  const area = 164864 ** 2;
  let sum = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 12,
      b = indices[i + 1] * 12,
      c = indices[i + 2] * 12;
    const cross =
      (vertices[b + 2] - vertices[a + 2]) * (vertices[c] - vertices[a]) -
      (vertices[b] - vertices[a]) * (vertices[c + 2] - vertices[a + 2]);
    if (!(cross > 0)) assert.fail("Every water cell must face +Y");
    sum += cross * 0.5;
  }
  assert.equal(sum, area);
  for (let i = 0; i < vertices.length; i += 12) {
    if (vertices[i + 1] !== 0 || vertices[i + 4] !== 1)
      assert.fail("A water vertex left sea level");
    const x = vertices[i],
      z = vertices[i + 2];
    const h = Math.max(-8, Math.min(72, -0.002 * x - Math.sin(z * 0.02)));
    if (Math.abs(vertices[i + 11] * 80 - 8 - h) > 1e-4) assert.fail("Incorrect shore depth");
  }
});

test("wake strength follows low, continuous flight and never bridges camera cuts", () => {
  const wake = new Wake();
  assert.equal(wake.advance([4000, 3, 3000], 0, true).strength, 0);
  const fast = wake.advance([4000, 3, 2995], 0.05, true);
  assert.ok(fast.strength > 0.2 && Math.abs(fast.heading - 0.25) < 1e-4);
  assert.deepEqual(wake.advance([4000, 3, 2995], 0.05, true), fast);
  assert.equal(wake.advance([4000, 3, 2990], 0.1, false).strength, 0);
  assert.equal(wake.advance([4000, 85, 2985], 0.15, true).strength, 0);
  assert.equal(wake.advance([2000, 3, 1500], 0.2, true).strength, 0);
  assert.equal(wake.advance([2000, 3, 1499], 0.01, true).strength, 0);
});

test("a narrow meandering canyon retains deep water between steep dry banks", () => {
  const bedAt = (x: number, z: number) => Math.min(80, Math.hypot(x + 5200, z - 5296) * 0.85 - 15);
  const { vertices, indices } = bed(bedAt);
  assert.ok(vertices.byteLength + indices.byteLength < 28 * 1024 * 1024);
  let deepest = -Infinity;
  for (let i = 0; i < vertices.length; i += 12)
    deepest = Math.max(deepest, vertices[i + 11] * 80 - 8);
  assert.ok(deepest > 13, "A river between the coarse world-grid points turned into a shoal");
});

test("steep canyon cells preserve the original eight metre soundings", () => {
  const sample = (x: number, z: number) =>
    Math.min(35, Math.hypot(x + 15416, z - 11208) * 2.2 - 11.49);
  const { vertices: v } = bed(sample);
  let measured = 0;
  for (let i = 0; i < v.length; i += 12)
    if (v[i] === -15416 && v[i + 2] === 11208) measured = v[i + 11] * 80 - 8;
  assert.ok(Math.abs(measured - 11.49) < 1e-4);
});

test("shoreward gradients cross the 8 m and 32 m join without extra terrain lookups", () => {
  let reads = 0;
  const { vertices: v } = bed((x, z) => {
    reads++;
    return 0.041 * (z - 4800) - 0.026 * (x - 1280) - 0.4;
  });
  assert.ok(reads <= 2_586_191);
  let checked = 0;
  for (let i = 0; i < v.length; i += 12) {
    const x = v[i],
      z = v[i + 2];
    if (!Number.isFinite(v[i + 6] + v[i + 7])) assert.fail("Invalid bank inclination");
    if (![1272, 1280, 1312].includes(x) || ![4768, 4800, 4832].includes(z)) continue;
    assert.ok(Math.abs(v[i + 6] - 0.026) < 1e-6, "Incorrect depth change along X");
    assert.ok(Math.abs(v[i + 7] + 0.041) < 1e-6, "Incorrect depth change along Z");
    checked++;
  }
  assert.equal(checked, 9);
});

test("a deep corner does not cut a diagonal trench across the shallow bank", () => {
  const { vertices: v, indices } = bed((x, z) => {
    if (Math.abs(x - 52) > 4 || Math.abs(z - 4884) > 4) return 25;
    return x === 48 && z === 4888 ? -8 : -0.4;
  });
  let found = 0;
  for (let i = 0; i < indices.length; i += 3)
    for (let k = 0; k < 3; k++) {
      const a = 12 * indices[i + k],
        b = 12 * indices[i + ((k + 1) % 3)];
      if (v[a] + v[b] !== 104 || v[a + 2] + v[b + 2] !== 9768) continue;
      if (Math.abs(v[a] - v[b]) !== 8 || Math.abs(v[a + 2] - v[b + 2]) !== 8) continue;
      const center = (v[a + 11] + v[b + 11]) * 40 - 8;
      assert.ok(Math.abs(center - 0.4) < 1e-5, "Deep water cut into the shelf");
      found++;
    }
  assert.equal(found, 2);
});
