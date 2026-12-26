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
