import assert from "node:assert/strict";
import { test } from "node:test";
import { invert, multiply, transformPoint } from "@crystal/geometry";
import {
  arcade,
  gallery,
  galleryLights,
  galleryMouldings,
  galleryPier,
  portalPlaque,
  vault,
} from "../gallery.ts";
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

function bounds(frame: Float32Array, part: Float32Array) {
  const local = multiply(frame, part);
  const vertices = corners.map((c) => transformPoint(local, c));
  const range = (i: number) => {
    const coordinates = vertices.map((v) => v[i]);
    return { min: Math.min(...coordinates), max: Math.max(...coordinates) };
  };
  return { x: range(0), y: range(1), z: range(2) };
}

test("Gallery stripes remain above the stone collars and anchored in the shaft on every bend", () => {
  for (let d = gallery.start; d <= gallery.end; d += gallery.span)
    for (const side of [-1, 1]) {
      const { shaft, collars, stripes } = galleryPier(d, side);
      const frame = invert(shaft);
      const stone = collars.map((part) => bounds(frame, part));
      const portal = d === gallery.start || d === gallery.end;
      assert.equal(stripes.length, portal ? 0 : 6);
      let previous = stone[0].y.max;
      for (const piece of stripes) {
        const { x, y, z } = bounds(frame, piece);
        assert.ok(x.min > -0.5 && x.max < 0.5, `Stripe exits shaft at ${d}`);
        assert.ok(
          y.min > previous + 0.0003 && y.max < stone[2].y.min,
          `Stripe crosses its neighbour at ${d}`,
        );
        previous = y.max;
        const above = stone.filter((c) => c.y.min < y.max && c.y.max > y.min);
        const front = Math.min(-0.5, ...above.map((c) => c.z.min));
        assert.ok(z.min < front - 0.02, `Stripe intersects collar face at ${d} side ${side}`);
        assert.ok(z.max > -0.495, `Detached stripe at ${d} side ${side}`);
      }
    }
});

test("Gallery pier lamps and pipes stay seated on both banks", () => {
  for (let d = gallery.start; d <= gallery.end; d += gallery.span)
    for (const side of [-1, 1]) {
      const { shaft, collars, bracket, lens, rails } = galleryPier(d, side);
      const frame = invert(shaft);
      const body = bounds(frame, bracket);
      const glow = bounds(frame, lens);
      const inner = (part: typeof body) => Math.min(Math.abs(part.x.min), Math.abs(part.x.max));
      const outer = (part: typeof body) => Math.max(Math.abs(part.x.min), Math.abs(part.x.max));
      assert.ok(inner(body) < 0.495 && outer(body) > 0.55, `Unseated bracket at ${d}`);
      assert.ok(
        inner(glow) < outer(body) - 0.01 && outer(glow) > outer(body) + 0.02,
        `Buried lamp at ${d}`,
      );
      for (const { bottom, top } of rails) {
        for (const [point, collar] of [
          [bottom, collars[1]],
          [top, collars[4]],
        ] as const) {
          const [x, y, z] = transformPoint(invert(collar), point);
          assert.ok(
            Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) < 0.49,
            `Pipe misses collar at ${d}`,
          );
        }
      }
    }
});

test("Stone and metal courses meet edge to edge with open ends only at the gallery piers", () => {
  for (let d = gallery.start; d <= gallery.end; d += gallery.span) {
    const { stone, inlay } = galleryMouldings(d);
    const frames = [d, d + gallery.span].flatMap((at) =>
      [-1, 1].flatMap((side) => {
        const { shaft, collars } = galleryPier(at, side);
        return [shaft, ...collars].map((m) => invert(m));
      }),
    );
    for (const { vertices, indices } of [stone, inlay]) {
      const edges = new Map<string, { uses: number; first: number }>();
      const position = (i: number) =>
        [vertices[i * 12], vertices[i * 12 + 1], vertices[i * 12 + 2]] as const;
      for (let i = 0; i < indices.length; i++) {
        const first = indices[i],
          next = indices[i % 3 === 2 ? i - 2 : i + 1];
        const key = [position(first).join(","), position(next).join(",")].sort().join("|");
        const match = edges.get(key);
        if (match) match.uses++;
        else edges.set(key, { uses: 1, first });
      }
      let open = 0;
      for (const { uses, first } of edges.values()) {
        if (uses === 2) continue;
        assert.equal(uses, 1, "Overlapping faces at a masonry joint");
        const p = position(first);
        assert.ok(
          frames.some((frame) => transformPoint(frame, p).every((v) => Math.abs(v) < 0.5)),
          `Open seam at ${p}`,
        );
        open++;
      }
      assert.ok(open > 0, "Course must end inside its supporting piers");
    }
  }
});

test("The stone behind the capitals reaches each pier without a slot of sky", () => {
  for (let d = gallery.start; d < gallery.end; d += gallery.span) {
    const { vertices } = arcade(d);
    for (const at of [d, d + gallery.span]) {
      const heights: number[] = [];
      for (let i = 0; i < vertices.length; i += 12) {
        const p = [vertices[i], vertices[i + 1], vertices[i + 2]] as const;
        if (Math.abs(station(p) - at) < 0.001 && Math.abs(distanceToRoad(p, at) + 9.87) < 0.001) {
          heights.push(p[1] - trackPosition(at, -9.87)[1]);
        }
      }
      assert.ok(
        Math.min(...heights) < 3.13 && Math.max(...heights) > 10.9,
        `Missing wall at ${at}`,
      );
    }
  }
});
