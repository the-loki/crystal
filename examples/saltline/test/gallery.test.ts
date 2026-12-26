import assert from "node:assert/strict";
import { test } from "node:test";
import { arcade, gallery, galleryLights, vault } from "../gallery.ts";
import { distanceToRoad, station, trackPosition } from "../road.ts";

test("the vault follows the bank and grade without closing the sea windows or clipping the car", () => {
  const { start, end, span } = gallery;
  assert.ok(start > 1167 && end < 1361);
  for (let d = start; d < end; d += span) {
    const mesh = vault(d);
    const opening = arcade(d);
    for (const { vertices: v } of [mesh, opening]) {
      assert.ok(v.every(Number.isFinite));
      for (let i = 0; i < v.length; i += 12) {
        const point = [v[i], v[i + 1], v[i + 2]] as const;
        const deep = station(point);
        const lane = distanceToRoad(point, deep);
        const h = point[1] - trackPosition(deep, lane)[1];
        assert.ok(
          Math.abs(lane) > 8.7 || h > 7.05,
          `clearance near ${deep} lane ${lane} height ${h}`,
        );
        assert.ok(Math.abs(Math.hypot(v[i + 3], v[i + 4], v[i + 5]) - 1) < 0.01);
        if (v === opening.vertices && Math.abs(deep - d - span / 2) < 1.3) assert.ok(h > 6.24);
      }
    }
  }
});
test("gallery lighting scales with camera travel and only uses a small set of nearby lamps", () => {
  assert.deepEqual(galleryLights(390), []);
  for (let d = gallery.start; d < gallery.end; d += 1.5) {
    const lights = galleryLights(d);
    assert.ok(lights.length >= 4 && lights.length <= 12);
    assert.ok(lights.some((l) => Math.abs(station(l.position) - d) <= 6.1));
    for (const light of lights) assert.ok(light.radius > 8 && light.intensity > 0);
  }
});
