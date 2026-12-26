import { strict as assert } from "node:assert";
import { test } from "node:test";
import { transform, transformPoint } from "@crystal/geometry";
import type { Instance } from "@crystal/renderer";
import { allowsRock } from "../../terrain/rocks.ts";
import { courierAt, lanes } from "../flights.ts";
import { heightAt, inspect } from "./field.ts";

test("Freight wings loop above the measured terrain without crossing a survey site or the dune field", () => {
  assert.ok(lanes.length >= 6);
  const ids = new Set(lanes.map((r) => r.id));
  assert.equal(ids.size, lanes.length);
  for (const route of lanes) {
    for (let frame = 0; frame < 180; frame++) {
      const t = (route.seconds * frame) / 180;
      const lead = courierAt(route, t);
      for (let wing = 0; wing < route.planes; wing++) {
        const {
          position: [x, y, z],
          rotation,
        } = courierAt(route, t, wing);
        assert.ok(x < 9370 || z < 9870);
        assert.ok(allowsRock(x, z, 54), route.id);
        assert.ok(y > 96 + Math.max(0, heightAt(x, z)), route.id);
        if (wing > 0) assert.ok(Math.hypot(x - lead.position[0], z - lead.position[2]) > 52);
        const later = courierAt(route, t + 0.05, wing).position;
        const velocity = later.map((v, i) => 20 * (v - [x, y, z][i]));
        const speed = Math.hypot(...velocity);
        const forward = transformPoint(transform([0, 0, 0], rotation), [0, 0, 1]);
        assert.ok(speed > 41 && speed < 142);
        assert.ok(velocity.reduce((d, v, i) => d + forward[i] * v, 0) / speed > 0.9992);
        const loop = courierAt(route, t + route.seconds, wing);
        assert.ok(
          Math.hypot(loop.position[0] - x, loop.position[1] - y, loop.position[2] - z) < 1e-6,
        );
      }
    }
  }
});

test("Rendered freight columns bank around their published positions, then disappear beyond radio range", () => {
  const { build, points, paints } = inspect();
  const traffic = build();
  const t = 11.2;
  const lead = courierAt(lanes[0], t);
  const row = traffic
    .update(lead.position, t, 1, lead.position, 0.32)
    .find((r) => r.pbr && paints.get(r.pbr) === 2013);
  assert.ok(row);
  const models = new Set();
  for (let i = 0; i < 3; i++) {
    const { position, rotation } = courierAt(lanes[0], t, i);
    const expected = transform(position, rotation);
    const n = row.instances.findIndex(
      (item) => item.model[12] === expected[12] && item.model[14] === expected[14],
    );
    assert.ok(n >= 0);
    const craft: Instance = row.instances[n];
    assert.deepEqual(craft.model, expected);
    models.add(craft.motionId);
  }
  assert.equal(models.size, 3);
  let span = 0;
  points([row], ([x, y, z]) => {
    const m = Math.min(
      ...row.instances.map((i) => Math.hypot(i.model[12] - x, i.model[13] - y, i.model[14] - z)),
    );
    span = Math.max(span, m);
  });
  assert.ok(span > 16 && span < 39);
  assert.ok(
    traffic
      .update([-15300, 4800, 15300], t, 1, lead.position, 0.32)
      .every((r) => !r.pbr || paints.get(r.pbr) !== 2013),
  );
  traffic.destroy();
});

test("Opposite wing tips meet their running lights at the same height", () => {
  const { build, paints, meshes } = inspect();
  const traffic = build();
  const lead = courierAt(lanes[0], 10);
  const row = traffic
    .update(lead.position, 10, 1, lead.position, 0)
    .find((r) => r.pbr && paints.get(r.pbr) === 2013);
  assert.ok(row);
  const v = meshes.get(row.mesh)?.vertices;
  assert.ok(v);
  const low = [Infinity, Infinity],
    high = [-Infinity, -Infinity];
  for (let i = 0; i < v.length; i += 12) {
    if (Math.abs(v[i]) < 22.9) continue;
    const k = Number(v[i] > 0);
    low[k] = Math.min(low[k], v[i + 1]);
    high[k] = Math.max(high[k], v[i + 1]);
  }
  assert.ok(low[0] > 0.52 && high[0] < 3.44);
  assert.ok(Math.abs(low[0] - low[1]) < 0.01 && Math.abs(high[0] - high[1]) < 0.01);
  traffic.destroy();
});

test("Vapour trails use both nacelles and follow the same turn on a cold replay", () => {
  const { build, paints } = inspect();
  const traffic = build();
  const t = 9.7;
  const lead = courierAt(lanes[0], t);
  const at = (time: number) => {
    const row = traffic
      .update(lead.position, time, 1, lead.position, 0)
      .find((r) => r.pbr && paints.get(r.pbr) === 2014);
    assert.ok(row?.transparent && row.castShadow === false);
    return row.instances.map((i) => i.model.slice());
  };
  const trails = at(t);
  for (const side of [-1, 1]) {
    for (const [segment, age] of [
      [0, 0],
      [1, 0.62],
      [2, 1.24],
    ] as const) {
      const { position, rotation } = courierAt(lanes[0], t - age);
      const nozzle = transformPoint(transform(position, rotation), [side * 10.54, -0.57, -13.81]);
      assert.ok(
        trails.some(
          (m) => Math.hypot(m[12] - nozzle[0], m[13] - nozzle[1], m[14] - nozzle[2]) < 0.01,
        ),
        String(segment),
      );
    }
  }
  assert.notDeepEqual(at(t + 4), trails);
  assert.deepEqual(at(t), trails);
  traffic.destroy();
});
