import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addScaled,
  assertFloat32Values,
  cross,
  dot,
  normalize,
  scale,
  subtract,
  type Vec3,
} from "@crystal/math";

test("Triangle edges define an oriented normal and a midpoint", () => {
  const origin: Vec3 = [1, 2, 3];
  const a = subtract([5, 2, 3], origin);
  const b = subtract([1, 4, 3], origin);
  const normal = cross(a, b);
  assert.deepEqual(normal, [0, 0, 8]);
  assert.equal(dot(a, b), 0);
  assert.deepEqual(scale(normalize(normal), 3), [0, 0, 3]);
  assert.deepEqual(addScaled(origin, a, 0.5), [3, 2, 3]);
  assert.throws(() => normalize([0, 0, 0]), RangeError);
});

test("Float32 inputs reject a missing axis and overflow before conversion", () => {
  assertFloat32Values([1, 2, 3], 3, "point");
  assert.throws(() => assertFloat32Values([1, 2], 3, "point"), /point/);
  assert.throws(() => assertFloat32Values([1, 2, Number.MAX_VALUE], 3, "point"), /point/);
});
