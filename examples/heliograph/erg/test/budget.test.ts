import assert from "node:assert/strict";
import { test } from "node:test";
import { createErg, ergSite } from "../index.ts";
import { points, recorder } from "./recorder.ts";

test("the walker and escorts share a single pose evaluation per frame", () => {
  let samples = 0;
  const district = createErg(recorder(), () => {
    samples++;
    return 71;
  });
  samples = 0;
  district.update(ergSite, 0, 0, ergSite, 0);
  // Five hulls on six ground points, eight feet on five each, one carrier
  // on five points, and at most 45 wakes and eight footfall plumes.
  assert.ok(samples <= 5 * 6 + 8 * 5 + 5 + 45 + 8, `${samples} height samples`);
  district.destroy();
});

test("a camera jumping past the widest carrier orbit never sees a frozen hull", () => {
  const district = createErg(recorder(), () => 71);
  const [x, y, z] = ergSite;
  const eye = [x + 8610, y, z - 2873] as const;
  function hull(t: number) {
    return district
      .update(eye, t, 0, ergSite, 0)
      .some((b) => String(b.instances[0].motionId).includes("/keel/"));
  }
  assert.equal(hull(223), true);
  assert.equal(hull(590), false);
  district.destroy();
});

test("submitted instances, resources and triangle counts stay bounded from deck to horizon", () => {
  const r = recorder(),
    district = createErg(r, () => 71);
  const [x, y, z] = ergSite;
  const initial = district.inspect();
  assert.ok(initial.bytes <= 8 * 1024 * 1024 && initial.materials <= 8);
  for (const { vertices, indices } of r.meshes.values()) {
    assert.ok(vertices.every(Number.isFinite));
    assert.ok(indices.every((i) => i < vertices.length / 12));
  }
  for (const [distance, budget] of [
    [0, 210000],
    [1600, 210000],
    [3400, 94000],
    [7300, 30000],
    [9600, 17700],
    [12900, 6300],
    [19300, 6300],
    [21400, 0],
  ]) {
    const rows = district.update([x, y + distance, z], 0.125, 0, ergSite, 0);
    const actual = district.inspect();
    let triangles = 0,
      instances = 0;
    const ids = new Set<string>();
    for (const b of rows) {
      const mesh = r.meshes.get(b.mesh);
      assert.ok(mesh);
      triangles += (mesh.indices.length * b.instances.length) / 3;
      instances += b.instances.length;
      for (const i of b.instances) {
        if (i.motionId === undefined) continue;
        const name = String(i.motionId);
        assert.ok(!ids.has(name), name);
        ids.add(name);
      }
    }
    assert.equal(actual.triangles, triangles);
    assert.equal(actual.instances, instances);
    assert.equal(actual.batches, rows.length);
    assert.equal(actual.bytes, initial.bytes);
    assert.ok(triangles <= budget, `${distance} m: ${triangles} > ${budget} triangles`);
  }
  district.destroy();
  assert.deepEqual(district.inspect(), {
    bytes: 0,
    meshes: 0,
    materials: 0,
    batches: 0,
    instances: 0,
    triangles: 0,
  });
});

test("the horizon keeps the two sail tips and the same rotating phase as the near wheel", () => {
  const r = recorder(),
    district = createErg(r, () => 71);
  const [x, y, z] = ergSite;
  function silhouette(distance: number, t: number) {
    const rows = district.update([x, y + distance, z], t, 0.7, ergSite, 0);
    const rotating = rows.find((b) => String(b.instances[0].motionId).includes("/skin/"));
    assert.ok(rotating);
    let left = 0,
      right = 0;
    points(rows, r.meshes, ergSite, (u, h, v) => {
      if (v < 181 || v > 410 || h < 390) return;
      left = Math.min(left, u);
      right = Math.max(right, u);
    });
    assert.ok(left < -453 && right > 435);
    return rotating.instances[0].model.slice();
  }
  const phase = silhouette(1900, 25);
  for (const d of [3400, 6300, 9400, 13400, 20900]) {
    assert.deepEqual(silhouette(d, 25), phase);
    assert.notDeepEqual(silhouette(d, 26), phase);
  }
  district.destroy();
});

test("at the station cutoff the inlet blades retire with their housings and the horizon keeps the survey deck", () => {
  const r = recorder(),
    station = createErg(r, () => 71);
  for (const d of [6250, 15000]) {
    const [x, y, z] = ergSite;
    const rows = station.update([x, y + d, z], 0, 0, ergSite, 0);
    assert.ok(!rows.some((b) => String(b.instances[0].motionId).includes("/inlet/")));
    let rim = -Infinity,
      pointsInRim = 0;
    points(rows, r.meshes, ergSite, (u, h, v) => {
      if (Math.hypot(u, v) > 35) return;
      rim = Math.max(rim, h);
      pointsInRim++;
    });
    assert.ok(pointsInRim >= 24 && Math.abs(rim) < 0.001);
  }
  station.destroy();
});

test("fleet culling skips dune sampling and never leaves a previous pose visible", () => {
  const r = recorder();
  let samples = 0;
  const station = createErg(r, () => {
    samples++;
    return 71;
  });
  const [x, y, z] = ergSite;
  const far = [x - 6730, y, z] as const;
  function hasBoat() {
    return station
      .update(far, 0, 0, ergSite, 0)
      .some((b) => String(b.instances[0].motionId).includes("/keel/"));
  }
  station.update(ergSite, 1, 0, ergSite, 0);
  samples = 0;
  assert.equal(hasBoat(), false);
  assert.equal(samples, 0);
  const near = station.update([x + 1580, y, z + 997], 0, 0, ergSite, 0);
  assert.ok(near.some((b) => String(b.instances[0].motionId).includes("/keel/")));
  samples = 0;
  assert.equal(hasBoat(), false);
  assert.equal(samples, 0);
  station.destroy();
});
