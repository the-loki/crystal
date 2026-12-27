import assert from "node:assert/strict";
import { test } from "node:test";
import { merge, plane, transform, type Vec3 } from "@crystal/geometry";
import { assertDistinctFaces } from "./faces.ts";

function plates(offset: Vec3, contrast = 1, yaw = 0) {
  const mesh = plane(4, 3);
  return merge([
    { mesh },
    { mesh, model: transform(offset, [0, yaw, 0]), color: [1 - contrast, 1, 1] },
  ]);
}

test("Overlapping painted plates cannot share depth within a millimetre", () => {
  assert.throws(() => assertDistinctFaces(plates([1, 0.0008, 0], 1, 0.2)), /overlap/);
  assertDistinctFaces(plates([0, 0.02, 0]));
  assertDistinctFaces(plates([0, 0, 0], 0.002));
  assertDistinctFaces(plates([4, 0, 0]));
  assertDistinctFaces(plates([3.99, 0, 0]));
});
