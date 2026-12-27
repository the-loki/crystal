import assert from "node:assert/strict";
import { test } from "node:test";
import { transform, transformPoint, type Vec3 } from "@crystal/geometry";
import { railFrame, railLength, railPoint, railSites } from "../line.ts";
import { heightAt } from "./relief.ts";

function distance(a: Vec3, b: Vec3) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

test("The West Cut and the eastern exchange are level. The winding main line stays above the actual ridge.", () => {
  assert.deepEqual(railPoint(0), [-5784, 445, -6656]);
  assert.deepEqual(railPoint(railLength), [-432, 347, -6420]);
  assert.ok(railLength > 5410 && railLength < 5430);
  assert.equal(railSites.length, 2);
  for (const site of railSites) {
    const [x, y, z] = site.position;
    assert.ok(y - heightAt(x, z) > 70);
    for (const d of [-390, 0, 390]) {
      const at = x < -3000 ? x + 5784 + d : railLength + x + 432 + d;
      assert.ok(distance(railPoint(at), [x + d, y, z]) < 0.002);
    }
  }
  for (let d = 0; d < railLength - 1; d += 2) {
    const { position: p, rotation } = railFrame(d);
    const next = railPoint(d + 1);
    assert.ok(Math.abs(distance(p, next) - 1) < 0.0003);
    assert.ok(Math.abs(p[1] - next[1]) < 0.065);
    const frame = transform(p, rotation);
    assert.ok(distance(transformPoint(frame, [0, 0, 1]), next) < 0.002);
    for (const side of [-12, 0, 12]) {
      const [x, y, z] = transformPoint(frame, [side, 0, 0]);
      assert.ok(y - heightAt(x, z) > 23, `Pier at ${d} m`);
      assert.ok(Math.hypot(x + 8620, z + 5350) > 3000);
      assert.ok(Math.hypot(x - 1200, z + 8750) > 2780);
      assert.ok(Math.hypot(x + 2640, z + 6888) > 550);
    }
  }
});

test("Chainage outside the buffers is rejected", () => {
  for (const d of [NaN, -1, Infinity, railLength + 1])
    assert.throws(() => railPoint(d), RangeError);
});
