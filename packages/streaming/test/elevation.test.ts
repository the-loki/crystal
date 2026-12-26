import assert from "node:assert/strict";
import { test } from "node:test";
import { heightmap } from "@crystal/streaming/clipmap";

const input = {
  origin: [-2, -3] as const,
  spacing: 2,
  width: 3,
  height: 2,
  values: new Float32Array([0, 1, 2, 3, 5, 8]),
};
test("height sampling matches a rectangular grid, bilinear interpolation and an extended boundary", () => {
  const field = heightmap(input);
  assert.deepEqual(field.bounds, [0, 8]);
  assert.equal(field.heightAt(-2, -3), 0);
  assert.equal(field.heightAt(0, -3), 1);
  assert.equal(field.heightAt(2, -1), 8);
  assert.equal(field.heightAt(-1, -2), 2.25);
  assert.equal(field.heightAt(1, -2), 4);
  assert.equal(field.heightAt(-9, -2), 1.5);
  assert.equal(field.heightAt(16, 7), 8);
  assert.throws(() => field.heightAt(0, NaN), RangeError);
});
test("incomplete or nonfinite maps fail before any GPU allocation", () => {
  for (const change of [
    { width: 1 },
    { height: 0 },
    { width: 3.5 },
    { spacing: 0 },
    { spacing: 1e100 },
    { origin: [0, NaN] as const },
    { values: new Float32Array(5) },
    { values: new Float32Array(6).fill(Infinity) },
  ])
    assert.throws(() => heightmap({ ...input, ...change }), RangeError);
});

test("the terrain fringe uses progressively coarser cells without changing the playable grid", () => {
  const side = 9;
  const grid = {
    origin: [-14, -14] as const,
    spacing: 2,
    width: side,
    height: side,
    border: 3,
    values: Float32Array.from({ length: side * side }, (_, i) => i),
  };
  const field = heightmap(grid);
  const position = [-14, -8, -4, -2, 0, 2, 4, 8, 14];
  for (const [z, y] of position.entries()) {
    for (const [i, x] of position.entries()) {
      assert.equal(field.heightAt(x, y), i + z * side);
      if (i === 8) continue;
      assert.ok(
        Math.abs(field.heightAt(0.4 * x + 0.6 * position[i + 1], y) - (i + 0.6 + z * side)) < 1e-6,
      );
    }
  }
  assert.equal(field.heightAt(-1e8, 1e8), 72);
  assert.equal(field.heightAt(1e8, -1e8), 8);
  for (const border of [-1, 0.1, 4, NaN])
    assert.throws(() => heightmap({ ...grid, border }), RangeError);
});
