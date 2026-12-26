import assert from "node:assert/strict";
import { test } from "node:test";
import { beaconLayout, lantern, optic } from "../beacon.ts";
import { bayShore, headland, islandElevation, islets, makeIsland } from "../islands.ts";
import { seaHeight } from "../marina/index.ts";
import { road, trackPosition } from "../road.ts";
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

test("the sea carries a continuous distance to rocks and bridge foundations without foam offshore", () => {
  const mesh = seaMesh().vertices;
  const grid = oceanGrid();
  function nearby(x: number, z: number) {
    function nearest(steps: number[], d: number) {
      return steps.reduce((i, v, j) => (Math.abs(v - d) < Math.abs(steps[i] - d) ? j : i), 0);
    }
    return mesh[(nearest(grid.x, x) * grid.z.length + nearest(grid.z, z)) * 12 + 9];
  }
  assert.ok(nearby(-310, 576) > 0.97);
  for (const station of [532, 760]) {
    const sample = (u: number, v: number) => {
      const [x, , z] = trackPosition(station, u);
      const { yaw } = road(station);
      if (station > 640) v = -v;
      return nearby(x + v * Math.sin(yaw), z + v * Math.cos(yaw));
    };
    for (const side of [-1, 1]) {
      assert.ok(sample(side * 13, 5) < 0.16, "Missing footing contact");
      assert.ok(sample(side * 13, 13) > 0.21 && sample(side * 13, 13) < 0.53);
      assert.ok(sample(side * 13, 37) > 0.92);
    }
  }
  let checks = 0;
  for (let i = 0; i < 180; i++) {
    const a = (i * Math.PI) / 90;
    const x = headland.x + headland.rx * Math.cos(a),
      z = headland.z + headland.rz * Math.sin(a);
    if (islandElevation(headland, x, z) >= 0) continue;
    if (islandElevation(headland, x - 3.6 * Math.cos(a), z - 3.6 * Math.sin(a)) <= 0) continue;
    assert.ok(nearby(x, z) < 0.29);
    checks++;
  }
  assert.ok(checks > 8);
});

test("steep island coasts shelter the lee side while the offshore swell stays open", () => {
  const { x, z } = oceanGrid();
  const data = seaMesh().vertices;
  function exposure(u: number, v: number) {
    const i = x.findIndex((k) => k >= u),
      j = z.findIndex((k) => k >= v);
    return data[(i * z.length + j) * 12 + 10];
  }
  assert.ok(exposure(-310, 576) > 0.95);
  assert.ok(exposure(-519, 921) > 0.89);
  assert.ok(exposure(-378, 921) < 0.58);
});
