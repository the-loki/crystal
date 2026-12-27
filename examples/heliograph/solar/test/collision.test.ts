import assert from "node:assert/strict";
import { test } from "node:test";
import type { Vec3 } from "@crystal/geometry";
import { solarColliders, solarSite } from "../index.ts";

const colliders = solarColliders();
function distance([x, y, z]: Vec3) {
  let nearest = Infinity;
  for (const { center, size, yaw = 0 } of colliders) {
    const dx = x - center[0],
      dz = z - center[2],
      s = Math.sin(yaw),
      c = Math.cos(yaw);
    const gap = (q: number, i: number) => Math.max(0, Math.abs(q) - size[i] / 2);
    nearest = Math.min(
      nearest,
      Math.hypot(gap(c * dx - s * dz, 0), gap(y - center[1], 1), gap(s * dx + c * dz, 2)),
    );
  }
  return nearest;
}

test("The station uses bounded static boxes with the control deck exactly on its scan datum", () => {
  assert.ok(colliders.length < 200);
  for (const { center, size, yaw = 0 } of colliders) {
    assert.ok([...center, ...size, yaw].every(Number.isFinite));
    assert.ok(size.every((s) => s > 0));
  }
  assert.equal(distance(solarSite), 0);
  assert.equal(distance([solarSite[0], solarSite[1] + 5, solarSite[2]]), 5);
  for (let y = 270; y < 940; y += 10) assert.ok(distance([1200, y, -8360]) > 7);
});

test("A seven-metre hull can cross the 100 m sightline and skim the southern service road", () => {
  for (let z = -9620; z < -7770; z += 13) {
    for (let i = 0; i < 32; i++) {
      const a = (i * Math.PI) / 16;
      assert.ok(distance([1200 + 50 * Math.cos(a), 548 + 50 * Math.sin(a), z]) >= 7);
    }
  }
  for (let z = -5750; z > -8275; z -= 10) {
    assert.ok(distance([1200, 201, z]) >= 7);
  }
});

test("The service ramps and optical gantry retain a clear seven metre passage under the span", () => {
  for (const [x, y, z] of [
    [-198, 2, 389],
    [183, 3, 353],
    [-258, 5, 456],
    [-138, 24, 456],
    [-198, 30, 456],
    [-166, 14, 456],
    [241, 7, 428],
    [125, 7, 448],
  ])
    assert.equal(distance([1200 + x, 180 + y, z - 8750]), 0, `Missed (${x}, ${y}, ${z})`);
  // The lower ends of the ramps must not retain the full threshold height.
  assert.ok(distance([1002, 183, -8335]) > 1.6);
  assert.ok(distance([1383, 183, -8368]) > 1.6);
  for (let z = 420; z < 584; z += 3) {
    assert.ok(distance([1002, 192, z - 8750]) > 7);
    assert.ok(distance([1383, 192, z - 8750]) > 7);
  }
});

test("Towers, galleries, slit domes, support buildings, pier arms and all three mirror belts intercept flight", () => {
  for (const [x, y, z] of [
    [0, 132, -12],
    [0, 465, 0],
    [0, 211, 0],
    [172, 368, 0],
    [-173, 368, 0],
    [-281, 474, -33],
    [-233, 99, -52],
    [227, 117, 31],
    [-516, 325, -350],
    [-491, 89, 73],
    [194, 106, -361],
    [435, 114, 287],
    [498, 82, -204],
    [-197, 32, 276],
    [183, 44, 278],
    [293, 54, 287],
    [0, 37, 390],
  ]) {
    assert.equal(distance([1200 + x, 180 + y, z - 8750]), 0, `Missed (${x}, ${y}, ${z})`);
  }
  for (const r of [835, 1283, 1430, 1990, 2110, 2670]) {
    for (let i = 0; i < 216; i++) {
      const a = (i * Math.PI) / 108;
      if (Math.abs(Math.sin(a * 6)) * r < 440) continue;
      assert.equal(distance([1200 + r * Math.sin(a), 199, r * Math.cos(a) - 8750]), 0);
    }
  }
});

test("The static envelope catches deployed lenses, parked sensors and elevated coolant lines", () => {
  for (const [x, y, z] of [
    [-114, 435, -161],
    [150, 436, -127],
    [85, 574, 12],
    [-115, 483, -121],
    [-93, 469, -122],
    [-515, 419, -325],
    [-210, 226, -110],
    [104, 56, 320],
    [-493, 11, -39],
    [-497, 14, -241],
    [543, 100, 257],
    [439, 131, 192],
  ]) {
    assert.ok(distance([1200 + x, 180 + y, z - 8750]) < 6.7, `Missed (${x}, ${y}, ${z})`);
  }
});
