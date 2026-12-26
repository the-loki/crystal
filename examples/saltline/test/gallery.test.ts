import assert from "node:assert/strict";
import { test } from "node:test";
import { invert, multiply, transformPoint } from "@crystal/geometry";
import { arcade, gallery, galleryLights, portalPlaque, vault } from "../gallery.ts";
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

const corners = [-0.5, 0.5].flatMap((x) =>
  [-0.5, 0.5].flatMap((y) => [-0.5, 0.5].map((z) => [x, y, z] as const)),
);

test("portal stripes clear the column feet and stay flush with the inclined backing", () => {
  for (const d of [gallery.start, gallery.end]) {
    const front = d === gallery.start ? -1 : 1;
    for (const side of [-1, 1]) {
      const { base, stripes } = portalPlaque(d, side);
      assert.equal(stripes.length, 7);
      const inverse = invert(base);
      for (const stripe of stripes) {
        const local = multiply(inverse, stripe);
        let exposed = 0;
        for (const corner of corners) {
          const [x, y, z] = transformPoint(local, corner);
          assert.ok(Math.max(Math.abs(x), Math.abs(y)) < 0.5, "Stripe exceeds the backing");
          if (z * front > 0.51) exposed++;
          const p = transformPoint(stripe, corner);
          const at = station(p);
          const h = p[1] - trackPosition(at, distanceToRoad(p, at))[1];
          assert.ok(h > 0.85 && h < 2.775, "Stripe intersects the base or its cap");
        }
        assert.equal(exposed, 4, "One face must remain above the plaque");
      }
    }
  }
});
