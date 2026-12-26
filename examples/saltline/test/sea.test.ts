import assert from "node:assert/strict";
import { test } from "node:test";
import { beaconLayout, lantern, optic } from "../beacon.ts";
import { bayShore, headland, islandElevation, islets, makeIsland } from "../islands.ts";
import { seaHeight } from "../marina/index.ts";
import { oceanGrid, seaMesh, shallows } from "../sea.ts";

test("sea grid concentrates samples at the two berths and rests below the cliff toe", () => {
  const mesh = seaMesh();
  assert.ok(mesh.indices.length < 3_200_000);
  assert.ok(mesh.vertices.every(Number.isFinite));
  const q = oceanGrid();
  assert.equal(mesh.vertices.length / 12, q.x.length * q.z.length);
  for (const [steps, begin, end] of [
    [q.x, -520, 60],
    [q.z, 0, 2000],
  ] as const) {
    assert.ok(steps[0] < -2600 && steps[steps.length - 1] > 2300);
    for (let i = 1; i < steps.length; i++) {
      assert.ok(steps[i] > steps[i - 1]);
      if (steps[i - 1] > begin && steps[i] < end) assert.ok(steps[i] - steps[i - 1] <= 2.5);
    }
  }
  assert.ok(shallows(-318, 935) > shallows(-546, 935));
  for (let n = 0; n < 64; n++) assert.ok(Math.abs(seaHeight(n * 14, 688, n)) <= 0.115);
});

test("the harbor approaches stay clear of the ferry route and form dry foundations for the light", () => {
  for (let n = 0; n < 720; n++) {
    const x = -306 + 42 * Math.cos(n / 16),
      z = 557 + 108 * Math.sin(n / 16);
    assert.ok(bayShore(z) - x > 55);
    for (const island of islets) assert.ok(islandElevation(island, x, z) < 0);
  }
  assert.ok(islandElevation(headland, headland.x, headland.z) > 11);
  for (const island of islets) {
    const geom = makeIsland(island);
    assert.ok(geom.vertices.every(Number.isFinite));
    assert.ok(geom.indices.length > 800);
  }
});

test("the beacon gallery is level and all island stair landings sit on the stone approach", () => {
  const base = lantern(0, 0, 0);
  assert.deepEqual(base, [headland.x, headland.height, headland.z]);
  const { posts, treads, lights } = beaconLayout();
  for (const p of posts) assert.equal(p[1], base[1] + 24);
  assert.ok(lights[0][1] > base[1] + 26);
  for (const [i, t] of treads.entries()) {
    if (!i) continue;
    assert.ok(Math.abs(t[1] - treads[i - 1][1]) < 0.28);
  }
});

test("the harbor beacon sweeps the bay with no drift and repeats every twelve seconds", () => {
  const [x, y, z] = lantern(0, 26.8, 0);
  for (let i = 0; i < 24; i++) {
    const a = optic(i),
      b = optic(i + 12);
    assert.ok(Math.abs(Math.hypot(a[12] - x, a[14] - z) - 1.92) < 0.0001);
    assert.ok(Math.abs(a[13] - y) < 0.00001);
    for (let i = 0; i < 16; i++) assert.ok(Math.abs(a[i] - b[i]) < 1e-4);
  }
  assert.ok(Math.abs(optic(0)[12] - optic(6)[12]) > 1);
});
