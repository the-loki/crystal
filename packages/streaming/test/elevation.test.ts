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
