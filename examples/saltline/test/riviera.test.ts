import assert from "node:assert/strict";
import { test } from "node:test";
import type { Vec3 } from "@crystal/geometry";
import { transformPoint } from "@crystal/geometry";
import { routes } from "../marina/layout.ts";
import { coastPoint, district, hillside, planting, reefStones, uplandPoint } from "../riviera.ts";
import { distanceToRoad, station, trackPosition } from "../road.ts";
import { terrace } from "../town/terrain.ts";

test("stepped plots and banked shoulders only give way to water in the central channel", () => {
  for (let d = -120; d < 2100; d += 2) {
    for (const lane of [7.85, -7.85]) {
      const p = trackPosition(d, lane);
      const a = coastPoint(d, lane);
      assert.equal(a[0], p[0]);
      assert.equal(a[2], p[2]);
      if (d > 514 && d < 782) assert.ok(a[1] < -0.32);
      else if (d <= 470 || d >= 822) assert.ok(a[1] < p[1] && a[1] > p[1] - 0.13);
    }
    if (district(d) === 1)
      for (const lane of [-21, 18.7, 34.7, 77.7, 111.1]) {
        assert.ok(Math.abs(coastPoint(d, lane)[1] - terrace(d, lane)) < 0.18);
      }
  }
  const a = hillside(1190, 1280);
  assert.ok(a.vertices.every(Number.isFinite));
  assert.ok(a.indices.length > 13000);
});
test("both landing stages have a dry join and all ferry routes stay offshore", () => {
  for (const p of [
    [-316, 0.55, 935],
    [-237, 0.76, 1530],
  ] as const) {
    const d = station(p),
      offset = distanceToRoad(p, d);
    const y = coastPoint(d, offset)[1];
    assert.ok(y <= p[1] && p[1] - y < 0.15, `${y} at ${d},${offset}`);
    assert.ok(coastPoint(d, offset - 6)[1] < -0.38);
  }
  for (const { x, z, rx, rz } of routes)
    for (let i = 0; i < 108; i++) {
      const p: Vec3 = [x + rx * Math.cos(i * 0.062), 0, z + rz * Math.sin(i * 0.062)];
      const d = station(p);
      const offset = distanceToRoad(p, d);
      assert.ok(coastPoint(d, offset)[1] < -0.27, `check route near ${p}`);
    }
});
test("cliff bounds leave the road open at every bend and the forest grows on dry land", () => {
  const bands = reefStones();
  assert.ok(bands.length > 34);
  for (const { model } of bands)
    for (const x of [-45.1, -25, 0, 25, 47])
      for (const z of [-6.3, 4.8]) {
        const p = transformPoint(model, [x, 1, z]);
        const d = station(p);
        assert.ok(Math.abs(distanceToRoad(p, d)) > 9.2, `clearance near ${d}, ${p}`);
      }
  const plants = planting();
  assert.ok(plants.length > 4000);
  for (const { position: p, height } of plants) {
    assert.ok(height > 0 && p.every(Number.isFinite) && p[1] > 0);
  }
});

test("trees keep clear of the coastal gallery while brush covers the foot of the cliffs", () => {
  const plants = planting();
  let bushes = 0;
  for (const { position: p, kind, height } of plants) {
    const d = station(p);
    const lane = distanceToRoad(p, d);
    if (d >= 1172 && d <= 1356 && Math.abs(lane) < 16) assert.ok(height < 1.7);
    if (d >= 225 && d < 465 && lane >= 14 && lane < 25 && kind === "shrub") bushes++;
  }
  assert.ok(bushes > 244, bushes.toString());
});

test("urban terraces stop at the last homes and leave an irregular wooded upland", () => {
  for (const [a, b] of [
    [-40, 185],
    [871, 1100],
    [1440, 1960],
  ]) {
    let difference = 0;
    for (let d = a; d < b; d += 8) {
      const y = coastPoint(d, 206)[1];
      difference += Math.abs(y - coastPoint(d + 8, 206)[1]);
      assert.ok(y > coastPoint(d, 151)[1] - 9);
    }
    assert.ok((difference * 8) / (b - a) > 2, `Featureless ridge at ${a}`);
  }
  const alpine = planting().filter(
    (p) => p.height > 5 && distanceToRoad(p.position, station(p.position)) > 164,
  );
  assert.ok(alpine.length > 330);
});

test("pine roots follow the two triangles of each coarse hillside cell, even at the steepest bends", () => {
  const a = 1520,
    b = 1790;
  const mesh = hillside(a, b);
  const { vertices: v } = mesh;
  const width = b - a + 1;
  const j0 = v.length / 12 / width - 39;
  for (let lane = 156.71; lane < 232; lane += 4.317) {
    const row = Math.floor((lane - 155) / 7);
    for (let d = a + 0.137; d < b; d += 2.823) {
      const p = uplandPoint(d, lane);
      const u = d - Math.floor(d),
        w = (lane - 155) / 7 - row;
      const h = (x: number, z: number) =>
        v[12 * ((j0 + row + z) * width + Math.floor(d) - a + x) + 1];
      const expected =
        u + w < 1
          ? (1 - u - w) * h(0, 0) + u * h(1, 0) + w * h(0, 1)
          : (u + w - 1) * h(1, 1) + (1 - u) * h(0, 1) + (1 - w) * h(1, 0);
      assert.ok(Math.abs(p[1] - expected) < 0.001);
    }
  }
});
