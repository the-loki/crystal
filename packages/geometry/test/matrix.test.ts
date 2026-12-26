import assert from "node:assert/strict";
import { test } from "node:test";
import * as g from "@crystal/geometry";

function close(actual: readonly number[], expected: readonly number[], epsilon = 1e-5) {
  assert.equal(actual.length, expected.length);
  for (const [index, value] of expected.entries()) {
    assert.ok(Math.abs(actual[index] - value) < epsilon, `${actual} != ${expected}`);
  }
}

test("A parent transform applies after local scale, rotation and translation", () => {
  const local = g.transform([1, 2, 3], [0, Math.PI / 2, 0], [2, 3, 4]);
  const parent = g.transform([5, 0, 0], [0, 0, Math.PI / 2], 2);
  close(g.transformPoint(local, [1, 2, 0]), [1, 8, 1]);
  close(g.transformPoint(g.multiply(parent, local), [1, 2, 0]), [-11, 2, 2]);
  close(g.transformPoint(g.transform(), [3, 4, 5]), [3, 4, 5]);
});

test("XYZ Euler angles and normalized XYZW quaternions apply the same rotation", () => {
  const euler = g.transform([0, 0, 0], [Math.PI / 2, Math.PI / 2, 0]);
  const quat = g.transform([0, 0, 0], [1, 1, -1, 1]);
  close([...euler], [...quat]);
  close(g.transformPoint(euler, [0, 1, 0]), [1, 0, 0]);
  assert.throws(() => g.transform([1, 2, 3], [0, 0, 0, 0]), /quaternion/i);
});

test("Perspective and orthographic cameras map near to one and far to zero", () => {
  const p = g.perspective(Math.PI / 2, 2, 1, 101);
  close(g.transformPoint(p, [2, 1, -1]), [1, 1, 1]);
  close(g.transformPoint(p, [0, 0, -101]), [0, 0, 0]);
  const ortho = g.orthographic(-3, 5, -2, 4, 1, 101);
  close(g.transformPoint(ortho, [-3, 4, -1]), [-1, 1, 1]);
  close(g.transformPoint(ortho, [5, -2, -101]), [1, -1, 0]);
});

test("The camera faces local -Z, preserving Y-up and a stable overhead view", () => {
  const opts = {
    position: [5, 0, 0],
    target: [0, 0, 0],
    aspect: 1,
    fovY: Math.PI / 2,
    near: 1,
    far: 10,
  } as const;
  const frame = g.camera(opts);
  close(frame.position, [5, 0, 0]);
  close(g.transformPoint(frame.viewProjection, [4, 1, -1]), [1, 1, 1]);
  const top = g.lookAt([0, 2, 0], [0, 0, 0]);
  close(g.transformPoint(top, [1, 0, -1]), [1, 1, -2]);
  assert.throws(() => g.lookAt([0, 0, 0], [0, 0, 0]));
  assert.throws(() => g.perspective(0, 1, 1, 10));
  assert.throws(() => g.orthographic(-1, 1, 0, 0, 1, 10));
  assert.throws(() => g.transformPoint(g.perspective(1, 1, 1, 10), [0, 0, 0]));
});

test("Reverse depth keeps millimetre layers distinct at long range in float32", () => {
  const near = 0.076,
    far = 3950;
  const projection = g.perspective(Math.PI / 2, 1, near, far);
  const depth = (d: number) => Math.fround(g.transformPoint(projection, [0, 0, -d])[2]);
  close([depth(near), depth(far)], [1, 0]);
  for (const distance of [1, 25, 400, 1000, 3020])
    assert.ok(depth(distance) > depth(distance + 0.002));
  const lens = g.camera({
    position: [0, 0, 865],
    target: [0, 0, 0],
    aspect: 1,
    near,
    far,
  });
  close([g.transformPoint(lens.viewProjection, [0, 0, 765])[2]], [depth(100)], 1e-8);
});

test("The rotation supplied to a physics body is the one used in its rendered transform", () => {
  const angles = [0.041, -2.43, 0.137] as const;
  const rotation = g.quaternion(angles);
  close([...g.transform([0, 0, 0], rotation)], [...g.transform([0, 0, 0], angles)]);
  close(g.quaternion([0, 0, 0, 5]), [0, 0, 0, 1]);
  assert.throws(() => g.quaternion([NaN, 1, 2]), RangeError);
});
