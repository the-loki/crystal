import assert from "node:assert/strict";
import { test } from "node:test";
import { transform, transformPoint, type Vec3 } from "@crystal/geometry";
import { railLength, railPoint } from "../line.ts";
import { cars, railTraffic, run, trainAt, wheelbase } from "../traffic.ts";

function error(a: Vec3, b: Vec3) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

test("The consist stops to load in the west, unloads in the east and returns without a jump", () => {
  let east = false,
    west = false,
    loading = false,
    unloading = false;
  const dt = 1 / 60;
  let prev = run(-dt);
  for (let i = 0; i <= 60 * 400; i++) {
    const t = i * dt;
    const r = run(t);
    if (r.speed > 35) east = true;
    if (r.speed < -35) west = true;
    if (r.loading > 0) loading = true;
    if (r.unloading > 0) unloading = true;
    if (r.loading + r.unloading > 0) assert.equal(r.speed, 0);
    assert.ok(r.fill >= 0 && r.fill <= 1);
    assert.ok(Math.abs(r.head - prev.head - r.speed * dt) < 0.0004);
    assert.ok(Math.abs(r.speed - prev.speed) < dt * 2.2);
    assert.ok(Math.abs(r.fill - prev.fill) < 0.003);
    assert.ok(r.head < railLength - 40 && r.head - 32 * (cars.length - 1) > 40);
    prev = r;
  }
  assert.ok(east && west && loading && unloading);
  assert.ok(run(306).speed < -35);
  const pos = trainAt(306, 12).position;
  assert.ok(error(pos, [-3476, 554, -6349]) < 475);
  assert.deepEqual(run(306), run(306));
});

test("A 25-car train straddles both rails around the S curve. Its rear cab faces out.", () => {
  assert.equal(cars.length, 25);
  assert.equal(cars[0], "cab");
  assert.equal(cars[24], "cab");
  assert.equal(railTraffic.length, cars.length);
  assert.equal(new Set(railTraffic.map((t) => t.name)).size, cars.length);
  for (const t of [0, 47, 62, 89, 111, 126, 135, 154, 180, 213, 245, 306, 361]) {
    const { head } = run(t);
    for (const [i, route] of railTraffic.entries()) {
      const { position, rotation } = trainAt(t, i);
      assert.deepEqual(route.at(t), { position, rotation });
      const m = transform(position, rotation);
      for (const d of [-wheelbase / 2, wheelbase / 2]) {
        const axle = transformPoint(m, [0, 0, d]);
        assert.ok(error(axle, railPoint(head - 32 * i + (i === 24 ? -d : d))) < 0.002);
      }
      if (i > 0) assert.ok(Math.abs(error(position, trainAt(t, i - 1).position) - 32) < 0.01);
      assert.ok(route.hulls.length > 0);
      for (const box of route.hulls) {
        assert.ok(box.size.every((s) => Number.isFinite(s) && s > 0));
        assert.ok(box.center[1] - box.size[1] / 2 >= -0.05);
        assert.ok(Math.abs(box.center[2]) + box.size[2] / 2 <= 16);
      }
    }
  }
  for (const x of [1.5, -1, 25, NaN]) assert.throws(() => trainAt(0, x), RangeError);
  assert.throws(() => trainAt(NaN), RangeError);
});
