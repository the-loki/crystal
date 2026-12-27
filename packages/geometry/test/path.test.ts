import assert from "node:assert/strict";
import { test } from "node:test";
import { type CameraKey, camera, cameraPath, type Vec3 } from "../src/index.ts";

function key(time: number, x: number, fovY = 0.9): CameraKey {
  return { time, position: [x, 3, 1], target: [x, 3, -5], fovY };
}
test("Camera paths are seekable and keep their original endpoints", () => {
  const position: [number, number, number] = [12, 3, 1];
  const rail = cameraPath([key(0, 0), { ...key(6, 12), position }]);
  position[0] = 900;
  assert.equal(rail.duration, 6);
  const pose = rail.sample(3);
  assert.deepEqual(pose.position, [6, 3, 1]);
  assert.deepEqual(rail.sample(-2).position, [0, 3, 1]);
  assert.deepEqual(rail.sample(12).position, [12, 3, 1]);
  assert.deepEqual(rail.sample(3), pose);
  assert.ok(camera({ ...pose, aspect: 16 / 9 }).viewProjection.every(Number.isFinite));
});

test("Unevenly spaced keys share a tangent and stop before reversing", () => {
  const rail = cameraPath([key(0, 0), key(1, 24), key(4, 26), key(5, -17), key(9, -17)]);
  const x = (t: number) => rail.sample(t).position[0];
  const d = 1e-5;
  assert.ok(Math.abs((x(1) - x(1 - d)) / d - (x(1 + d) - x(1)) / d) < 0.002);
  assert.ok(Math.abs((x(4) - x(4 - d)) / d) < 0.002);
  for (let step = 0; step <= 900; step++) {
    const t = step * 0.01;
    const v = x(t);
    assert.ok(v <= 26 && v >= -17);
    if (t >= 5) assert.equal(v, -17);
  }
});

test("Dolly zoom interpolates focal length logarithmically and rolls around the optical axis", () => {
  const rail = cameraPath([
    { ...key(0, 0, 2 * Math.atan(0.5)), roll: 0 },
    { ...key(2, 0, 2 * Math.atan(2)), roll: Math.PI },
  ]);
  const { fovY, up } = rail.sample(1);
  assert.ok(Math.abs(fovY - Math.PI / 2) < 1e-8);
  assert.ok(Math.abs(up[0] - 1) < 1e-8 && Math.abs(up[1]) < 1e-8);
  const top = (time: number) => ({ ...key(time, 0), target: [0, 0, 1] as Vec3 });
  const down = cameraPath([top(0), top(1)]).sample(0.5);
  assert.ok(camera({ ...down, aspect: 1 }).viewProjection.every(Number.isFinite));
});

test("Reject malformed keys and singular sight lines before drawing", () => {
  const a = key(0, 0),
    b = key(1, 1);
  for (const keys of [
    [],
    [a],
    [b, key(2, 2)],
    [a, a],
    [a, b, b],
    [a, b, key(0.5, 2)],
    [a, key(1, NaN)],
    [a, key(1, 2, 0)],
    [a, key(1, 2, Math.PI)],
    [a, { ...b, roll: Infinity }],
    [a, { ...b, target: b.position }],
  ]) {
    assert.throws(() => cameraPath(keys), RangeError);
  }
  const rail = cameraPath([a, { ...b, target: [1, 3, 7] }]);
  assert.throws(() => rail.sample(0.5), RangeError);
  assert.throws(() => rail.sample(Infinity), RangeError);
});
