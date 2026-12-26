import assert from "node:assert/strict";
import { test } from "node:test";
import { transform, transformPoint } from "@crystal/geometry";
import { createPhysics, type Quat } from "@crystal/physics";
import { airframe, turnRate } from "../attitude.ts";

test("HR-07 faces north at zero bearing and banks into a right turn", () => {
  const north = transform([0, 0, 0], airframe(0, 0, 0));
  assert.ok(transformPoint(north, [0, 0, 1])[2] < -0.99999);
  const right = transform([0, 0, 0], airframe(Math.PI / 2, 0.26, 0.46));
  const [x, y, z] = transformPoint(right, [0, 0, 1]);
  assert.ok(x > 0.95 && y > 0.25 && Math.abs(z) < 1e-5);
  assert.ok(transformPoint(right, [-1, 0, 0])[1] < -0.41);
});

test("the shortest arc crosses north and never flips with quaternion sign", () => {
  const a = airframe(0.01, 0.7, 1),
    b = airframe(Math.PI * 2 - 0.01, 0.7, 1);
  const omega = turnRate(a, b);
  assert.ok(Math.abs(omega[1] - 1.2) < 1e-5);
  assert.ok(Math.hypot(omega[0], omega[2]) < 1e-5);
  const q: Quat = [-a[0], -a[1], -a[2], -a[3]];
  assert.ok(Math.hypot(...turnRate(a, q)) < 1e-7);
});

test("a CCD body repeatedly rolling at high latitude follows the commanded local axes", async (t) => {
  const world = await createPhysics({
    gravity: [0, 0, 0],
    bodies: [
      {
        id: 1,
        shape: { type: "box", halfExtents: [5.36, 0.9, 4.1] },
        position: [15420, 4970, -15300],
        motion: "dynamic",
        continuous: true,
        rotation: airframe(0, 0, 0),
      },
    ],
  });
  t.after(() => world.dispose());
  let actual = airframe(0, 0, 0);
  for (let i = 1; i <= 1800; i++) {
    const target = airframe(i * 0.019, Math.sin(0.028 * i) * 0.6, Math.sin(0.041 * i) * 0.85);
    const { transforms: m } = world.step(1, [
      { type: "velocity", id: 1, velocity: [0, 0, 0], angularVelocity: turnRate(actual, target) },
    ]);
    actual = [m[3], m[4], m[5], m[6]];
    const product = actual.reduce((n, v, i) => n + v * target[i], 0);
    assert.ok(Math.abs(product) > 0.99999);
  }
});
