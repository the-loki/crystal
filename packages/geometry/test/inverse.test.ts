import assert from "node:assert/strict";
import { test } from "node:test";
import { camera, invert, transform, transformPoint } from "@crystal/geometry";

test("Screen depth and position unproject to a world point", () => {
  const matrix = camera({ position: [5, 3, -4], target: [0, 0, 0], aspect: 1.5 }).viewProjection;
  const point = [1.2, 2.2, 0.7] as const;
  const actual = transformPoint(invert(matrix), transformPoint(matrix, point));
  for (const [i, value] of point.entries()) assert.ok(Math.abs(actual[i] - value) < 0.0001);
  assert.throws(() => invert(transform([1, 2, 3], [0, 0, 0], 0)), /Singular/);
  assert.throws(() => invert(new Float32Array(15)), /matrix/);
  assert.throws(() => invert(new Float32Array(16).fill(Infinity)), /matrix/);
});
