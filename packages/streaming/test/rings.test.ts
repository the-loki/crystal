import assert from "node:assert/strict";
import { test } from "node:test";
import { gridIndices, ringLayout, ringOrigin } from "../src/terrain/rings.ts";

test("a full inner tile and hollow outer levels allocate exactly their covered area", () => {
  const grid = ringLayout({ segments: 32, levels: 3, spacing: 0.5 });
  assert.deepEqual(grid.steps, [0.5, 1, 2]);
  assert.equal(grid.vertices, 33 * 33);
  assert.equal(grid.triangles, 2 * (32 * 32 + 2 * 768));
  assert.equal(grid.span, 64);
  for (const solid of [false, true]) {
    const indices = gridIndices(32, solid);
    assert.equal(indices.length, 6 * (solid ? 1024 : 768));
    const area = new Uint8Array(1024);
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i],
        b = indices[i + 1],
        c = indices[i + 2];
      assert.ok(Math.max(a, b, c) < grid.vertices);
      assert.ok(
        ((b % 33) - (a % 33)) * (Math.floor(c / 33) - Math.floor(a / 33)) -
          ((c % 33) - (a % 33)) * (Math.floor(b / 33) - Math.floor(a / 33)) <
          0,
      );
      const x = Math.min(a % 33, b % 33, c % 33),
        z = Math.floor(Math.min(a, b, c) / 33);
      area[z * 32 + x]++;
    }
    for (let i = 0; i < 1024; i++) {
      const x = i % 32,
        z = Math.floor(i / 32);
      const hole = x >= 8 && x < 24 && z >= 8 && z < 24;
      assert.equal(area[i], solid || !hole ? 2 : 0);
    }
  }
});

test("negative coordinates stay on the same world lattice across both sides of the origin", () => {
  assert.deepEqual(ringOrigin([0, 25, -0.01], 0.5), [0, -0.5]);
  assert.deepEqual(ringOrigin([-1.26, 0, 7.99], 2), [-2, 6]);
  assert.deepEqual(ringOrigin([-16000.02, 27, 15999.5], 0.5), [-16000.5, 15999.5]);
  assert.throws(() => ringOrigin([Number.NaN, 0, 0], 1), RangeError);
  assert.throws(() => ringOrigin([2 ** 26, 0, 0], 0.5), RangeError);
});

test("ring size limits protect compute and memory budgets before creating a mesh", () => {
  const defaults = ringLayout({});
  assert.equal(defaults.vertices, 129 ** 2);
  assert.ok(defaults.span >= 65536);
  for (const segments of [0, 12, 26, 30.5, 260])
    assert.throws(() => ringLayout({ segments }), RangeError);
  for (const levels of [0, 1.2, 17]) assert.throws(() => ringLayout({ levels }), RangeError);
  for (const spacing of [Number.NaN, 0, -1, Infinity, 1e40, 1e-45])
    assert.throws(() => ringLayout({ spacing }), RangeError);
});
