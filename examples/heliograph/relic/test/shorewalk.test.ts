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

test("wind lifts the signal flags without moving their cable eyes or dipping into the tour", () => {
  const { city, paints, meshes } = field();
  try {
    const eye = world(691, 256, -173);
    function flags(time: number) {
      const row = city
        .update(eye, time, 1, eye, 0.863)
        .find((r) => r.pbr && paints.get(r.pbr) === 2116);
      assert.ok(row);
      const v = meshes.get(row.mesh)?.vertices;
      assert.ok(v);
      const poses = row.instances.map(({ model }) => {
        for (let i = 0; i < v.length; i += 12) {
          const y = transformPoint(model, [v[i], v[i + 1], v[i + 2]])[1];
          assert.ok(y > 258.34 && y < 263.08);
        }
        return model.slice();
      });
      return { poses, revision: row.revision };
    }
    const a = flags(17.35);
    assert.ok(a.poses.length > 10);
    assert.deepEqual(flags(17.35), a);
    const b = flags(19.82);
    assert.notEqual(a.revision, b.revision);
    for (let i = 0; i < a.poses.length; i++) {
      const x = a.poses[i],
        y = b.poses[i];
      assert.deepEqual(x.slice(12), y.slice(12));
      assert.deepEqual(x.slice(0, 4), y.slice(0, 4));
      assert.notDeepEqual(x.slice(4, 12), y.slice(4, 12));
    }
    assert.deepEqual(flags(17.35).poses, a.poses);
  } finally {
    city.destroy();
  }
});

test("both ends of each flag's top seam follow a cable segment", () => {
  const { city, paints, meshes } = field();
  try {
    const p = world(690, 256, -172);
    const rows = city.update(p, 22, 1, p, 1);
    const cables = rows.find((r) => r.pbr && paints.get(r.pbr) === 2114);
    const flags = rows.find((r) => r.pbr && paints.get(r.pbr) === 2116);
    assert.ok(cables && flags);
    const v = meshes.get(cables.mesh)?.vertices;
    assert.ok(v);
    const points = [];
    for (let i = 0; i < v.length; i += 12) {
      if (v[i + 1] > 258)
        points.push(transformPoint(cables.instances[0].model, [v[i], v[i + 1], v[i + 2]]));
    }
    for (const { model: m } of flags.instances) {
      const w = Math.hypot(m[0], m[1], m[2]);
      let left = false,
        right = false;
      for (const [x, y, z] of points) {
        const a = x - m[12],
          b = y - m[13],
          c = z - m[14];
        const run = (a * m[0] + b * m[1] + c * m[2]) / w;
        if (Math.abs(run) > 1.65 || a * a + b * b + c * c - run * run > 0.061 ** 2) continue;
        if (run < -0.7) left = true;
        if (run > 0.7) right = true;
      }
      assert.ok(left && right, "cloth turns away from its cable");
    }
  } finally {
    city.destroy();
  }
});

test("calm weather holds the cable still even as time advances", () => {
  const { city, paints } = field();
  try {
    const p = world(685, 255, -171.8);
    function yard(t: number, speed: number) {
      const flags = city
        .update(p, t, 1, p, 0.78, speed)
        .find((row) => row.pbr && paints.get(row.pbr) === 2116);
      assert.ok(flags);
      return flags.revision;
    }
    assert.equal(yard(12, 0), yard(18, 0));
    assert.notEqual(yard(18, 0), yard(18, 0.92));
    assert.throws(() => yard(18, Number.NaN), RangeError);
  } finally {
    city.destroy();
  }
});
