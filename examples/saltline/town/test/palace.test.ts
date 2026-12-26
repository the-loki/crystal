import assert from "node:assert/strict";
import { test } from "node:test";
import { transform, transformPoint } from "@crystal/geometry";
import { distanceToRoad, station } from "../../road.ts";
import { tag } from "../build.ts";
import { architecture } from "../houses.ts";
import { survey } from "../plan.ts";

test("the waterfront hotel keeps both round copper crowns and its colonnade at all distances", () => {
  const site = survey().parcels.find((p) => p.type === "palace");
  assert.ok(site && site.width >= 33 && site.d > 1620 && site.d < 1699);
  for (const level of [0, 1, 2] as const) {
    const { vertices: v, indices } = architecture("palace", level);
    assert.ok(indices.length / 3 < [26200, 11300, 4890][level]);
    const m = transform(site.position, [0, site.yaw, 0]);
    let left = 0,
      right = 0,
      arches = 0;
    for (let j = 0; j < v.length; j += 12) {
      const [x, y, z] = v.subarray(j, j + 3);
      const kind = Math.floor(v[j + 6]);
      if (y >= 22 && kind === tag.copper) x < 0 ? left++ : right++;
      if (y < 5 && kind === tag.marble) arches++;
      const p = transformPoint(m, [x, y, z]);
      assert.ok(
        distanceToRoad(p, station(p, site.d)) >= 10.99,
        `encroaching arcade at ${x},${y},${z}`,
      );
    }
    assert.ok(left > 50 && right > 50 && arches > 72);
  }
});

test("the upper terraces retain a planted forecourt between buildings and the retaining wall", () => {
  const { plants } = survey();
  const tall = plants.filter(
    (p) => p.height >= 8 && distanceToRoad(p.position, station(p.position)) > 29,
  );
  assert.ok(tall.length > 206);
});

test("the cinema faces arriving drivers with a sheltered marquee and original lobby art", () => {
  const house = survey().parcels.find((p) => p.type === "cinema");
  assert.ok(house && house.region === 0 && house.d > 7 && house.d < 30);
  const matrix = transform(house.position, [0, house.yaw, 0]);
  for (const level of [0, 1, 2] as const) {
    const { vertices: v, indices } = architecture("cinema", level);
    assert.ok(indices.length / 3 < [17100, 5900, 2700][level]);
    let low = 0,
      tall = 0,
      posters = 0;
    for (let i = 0; i < v.length; i += 12) {
      const [x, y, z] = v.subarray(i, i + 3);
      const p = transformPoint(matrix, [x, y, z]);
      const k = Math.floor(v[i + 6]);
      if (k === tag.marquee && y > 11 && z > 5) tall++;
      if (k === tag.marquee && y > 3.2 && y < 5 && z > 6.5) low++;
      if (k === tag.bill) posters++;
      assert.ok(distanceToRoad(p, station(p, house.d)) > 11.2);
    }
    assert.ok(tall > 20 && low > 24 && posters >= 8);
  }
});

test("the box office has two velvet queue lines and a backlit canopy facing both approaches", () => {
  const { vertices: v } = architecture("cinema", 0);
  let left = 0,
    right = 0,
    front = 0,
    bows = 0;
  for (let j = 0; j < v.length; j += 12) {
    const [x, y, z] = v.subarray(j, j + 3);
    const kind = Math.floor(v[j + 6]);
    if (kind === tag.velvet && y < 1.4 && z > 5.32) {
      if (x < 0) left++;
      else right++;
    }
    if (kind === tag.cinemaSign) z > 7 ? front++ : bows++;
  }
  assert.ok(left > 24 && right > 24 && front === 4 && bows === 8);
});
