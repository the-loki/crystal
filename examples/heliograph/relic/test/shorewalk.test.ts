import assert from "node:assert/strict";
import { test } from "node:test";
import { transformPoint } from "@crystal/geometry";
import { world, yaw } from "../placement.ts";
import { field } from "./field.ts";

test("the planters and street vendors stay on the sea side of both walking cameras", () => {
  const { city, paints, meshes } = field();
  try {
    const eye = world(703, 256, -172);
    const curb = world(0, 252, -168.1);
    function measure(x: number) {
      let count = 0,
        triangles = 0;
      for (const row of city.update(world(x, 256, -172), 18, 1, eye, 0)) {
        if (!row.pbr || paints.get(row.pbr) !== 2117) continue;
        const mesh = meshes.get(row.mesh);
        assert.ok(mesh);
        const v = mesh.vertices;
        for (const { model } of row.instances) {
          let lo = Infinity,
            hi = -Infinity;
          for (let i = 0; i < v.length; i += 12) {
            const [u, y, z] = transformPoint(model, [v[i], v[i + 1], v[i + 2]]);
            const d = (u - curb[0]) * Math.sin(yaw) + (z - curb[2]) * Math.cos(yaw);
            assert.ok(d > 0 && d < 5.61, "object caught the camera or crossed the parapet");
            if (y < 252.13) assert.ok(d > 1.705, "wheel over a drainage slot");
            lo = Math.min(lo, y);
            hi = Math.max(hi, y);
          }
          assert.ok(lo <= 252.03 && lo > 251.813, "missing contact with the paving");
          assert.ok(hi < 257.83, "lantern cable not clear");
          count++;
          triangles += mesh.indices.length / 3;
        }
      }
      return { count, triangles };
    }
    const near = measure(705);
    assert.ok(near.count > 5 && near.triangles < 19600);
    assert.equal(measure(1596).count, 0);
    assert.deepEqual(measure(729), near);
  } finally {
    city.destroy();
  }
});

test("the tea cart window relights on the evening walk", () => {
  const { city } = field();
  try {
    const p = world(702, 255.2, -165.8);
    function lamp(night: number) {
      city.update(p, 19, 1, p, night);
      const fixture = city
        .lights()
        .find(
          ({ position: [x, y, z], radius }) =>
            radius < 11 && Math.hypot(x - p[0], y - p[1], z - p[2]) < 2.21,
        );
      assert.ok(fixture);
      return fixture.intensity;
    }
    assert.ok(lamp(1) > lamp(0) * 5);
  } finally {
    city.destroy();
  }
});
