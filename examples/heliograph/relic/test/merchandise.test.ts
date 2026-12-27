import assert from "node:assert/strict";
import { test } from "node:test";
import { transformPoint } from "@crystal/geometry";
import { relicColliders } from "../index.ts";
import { world, yaw } from "../placement.ts";
import { field, gap, heightAt } from "./field.ts";

test("display tables face the walkway without crossing the seaward channel", () => {
  const { city, meshes, paints } = field();
  try {
    const p = world(728, 254.7, -171.8);
    let shopfronts = 0;
    for (const row of city.update(p, 19, 1, p, 0)) {
      if (!row.pbr || paints.get(row.pbr) !== 2115) continue;
      const v = meshes.get(row.mesh)?.vertices;
      assert.ok(v);
      let stocked = false;
      for (let i = 0; i < v.length; i += 12) {
        const y = v[i + 1],
          z = v[i + 2];
        if (y > 1 && y < 2.3 && z > 4.81) stocked = true;
        assert.ok(z < 6.14);
      }
      assert.ok(stocked, "vacant counter");
      shopfronts += row.instances.length;
    }
    assert.equal(shopfronts, 13);
  } finally {
    city.destroy();
  }
});

test("small gutter grilles do not consume one box per drain slot", () => {
  const { city, meshes, paints } = field();
  try {
    const p = world(741, 255, -172);
    const street = city.update(p, 19, 1, p, 0).find((r) => r.pbr && paints.get(r.pbr) === 2114);
    assert.ok(street);
    const mesh = meshes.get(street.mesh);
    assert.ok(mesh);
    assert.ok(mesh.indices.length / 3 < 6000);
  } finally {
    city.destroy();
  }
});

test("the counters fit between canopy posts at both levels of detail", () => {
  const { city, meshes, paints } = field();
  try {
    const hulls = relicColliders(heightAt);
    const poles = hulls.filter(({ size }) => size[0] === 1.45 && size[2] === 1.45);
    assert.ok(poles.length);
    const eye = world(713, 256, -172);
    const shops = city
      .update(eye, 18, 1, eye, 0)
      .filter((r) => r.pbr && paints.get(r.pbr) === 2115);
    const models = shops.flatMap((r) => r.instances.map((i) => i.model));
    const deck = world(0, 252, -175.72);
    for (const row of shops) {
      const v = meshes.get(row.mesh)?.vertices;
      assert.ok(v);
      for (const { model } of row.instances) {
        const [a, b, c] = transformPoint(model, [0, 2, 0]);
        assert.equal(gap(hulls, [a, b, c]), 0);
        for (const {
          center: [x, , z],
        } of poles) {
          const dx = (x - a) * model[0] + (z - c) * model[2];
          const w = Math.hypot(model[0], model[2]);
          assert.ok(Math.abs(dx) / w > w * 5.23 + 0.93, "a pole through the back of a shop");
        }
        for (let j = 0; j < v.length; j += 12) {
          const [x, , z] = transformPoint(model, [v[j], v[j + 1], v[j + 2]]);
          const front = (x - deck[0]) * Math.sin(yaw) + (z - deck[2]) * Math.cos(yaw);
          assert.ok(front < 0, "shop protruding into the walking lane");
        }
      }
    }
    const outer = world(1400, 430, -115);
    const proxies = city.update(outer, 18, 1, outer, 0).flatMap((r) => r.instances);
    for (const m of models) assert.ok(proxies.some((i) => m.every((a, j) => a === i.model[j])));
  } finally {
    city.destroy();
  }
});

test("the traders have task lights below the eaves at dusk", () => {
  const { city } = field();
  try {
    const p = world(704, 255, -174);
    city.update(p, 17, 1, p, 1);
    const lights = city
      .lights()
      .filter(
        ({ radius, position: [x, y, z], intensity }) =>
          radius < 13 && y > 254 && y < 256 && intensity > 1 && Math.hypot(x - p[0], z - p[2]) < 32,
      );
    assert.ok(lights.length >= 2);
  } finally {
    city.destroy();
  }
});
