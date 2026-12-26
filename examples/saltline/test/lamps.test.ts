import assert from "node:assert/strict";
import { test } from "node:test";
import { invert, transform, transformPoint } from "@crystal/geometry";
import type { Light } from "@crystal/lights";
import { carRestHeight } from "../car/index.ts";
import { driver, liveries } from "../field.ts";
import { galleryLights } from "../gallery.ts";
import { appendLamps } from "../lamps.ts";

test("The beam pair follows the interpolated chassis and avoids lighting the bonnet", () => {
  const lights: Light[] = [];
  const base = transform([71, -4, 116], [0.09, -0.791, 0.14]);
  const self = driver(0);
  self.brake = 0;
  appendLamps(lights, base, self, 0);
  assert.equal(lights.length, 2);
  for (const [i, lamp] of lights.entries()) {
    assert.equal(lamp.type, "spot");
    const [x, y, z] = transformPoint(invert(base), lamp.position);
    assert.ok(
      Math.abs(x - (i ? 1 : -1) * 0.626) < 0.035 &&
        Math.abs(y + carRestHeight - 0.59) < 0.08 &&
        z > 2.16,
    );
    const [a, b, c] = lamp.direction;
    const dot = (column: number) => base[column] * a + base[column + 1] * b + base[column + 2] * c;
    assert.ok(dot(8) > 0.95 && dot(4) < -0.089);
    assert.ok(lamp.outerAngle > lamp.innerAngle);
  }
});

test("The local braking and exhaust lights share the tile budget with all gallery lamps", () => {
  const base = transform();
  for (let d = 1175; d <= 1365; d += 3) {
    const lights: Light[] = galleryLights(d);
    for (let i = 0; i < liveries.length; i++) {
      const r = driver(i);
      r.distance = d;
      r.boost = 0.89;
      const before = lights.length;
      appendLamps(lights, base, r, d);
      const added = lights.slice(before);
      assert.ok(added.some((l) => l.type === "point" && l.color[2] > l.color[0]));
      if (i === 0)
        assert.ok(added.filter((l) => l.type === "point" && l.color[0] > l.color[2]).length === 2);
    }
    assert.ok(lights.length <= 24);
  }
  const lights: Light[] = [];
  const r = driver(1);
  r.boost = 1;
  appendLamps(lights, base, r, 100);
  assert.equal(lights.length, 0);
  r.done = 1;
  appendLamps(lights, base, r, r.distance);
  assert.equal(lights.length, 1);
  assert.ok(lights[0].color[0] > lights[0].color[2]);
});
