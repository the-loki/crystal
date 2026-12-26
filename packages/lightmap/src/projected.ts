import type { Vec3 } from "@crystal/renderer";
import {
  area,
  bounce,
  cross,
  direction,
  dot,
  offset,
  type Patch,
  type Plane,
  point,
  reflectedLight,
} from "./patch.ts";

export type Integration = "midpoint" | "projected";

type Polygon = Vec3[];
interface HalfSpace {
  normal: Vec3;
  distance: number;
}

function split(points: Polygon, { normal, distance }: HalfSpace) {
  const inside: Polygon = [],
    outside: Polygon = [];
  let a = points[points.length - 1];
  let start = dot(a, normal) - distance;
  for (const b of points) {
    const end = dot(b, normal) - distance;
    if (start > 0 !== end > 0) {
      const t = start / (start - end);
      const edge: Vec3 = [
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t,
      ];
      inside.push(edge);
      outside.push(edge);
    }
    (end > 0 ? inside : outside).push(b);
    a = b;
    start = end;
  }
  return { inside, outside };
}

// Work in coordinates relative to the receiver. A screen occludes points beyond
// its plane and between the four planes through its edges and the receiver.
function shadow(points: Polygon, axis: Vec3) {
  const depth = dot(points[0], axis);
  if (!depth) return [];
  const flip = (v: Vec3): Vec3 => (depth < 0 ? [-v[0], -v[1], -v[2]] : v);
  const planes: HalfSpace[] = [{ normal: flip(axis), distance: Math.abs(depth) * (1 + 1e-8) }];
  for (let i = 0; i < 4; i++) {
    const side = cross(points[i], points[(i + 1) % 4]);
    planes.push({ normal: flip(side), distance: 0 });
  }
  return planes;
}
function visible(source: Polygon, planes: HalfSpace[]): Polygon[] {
  if (planes.length === 0) return [source];
  let remaining = source;
  const pieces: Polygon[] = [];
  for (const plane of planes) {
    const { inside, outside } = split(remaining, plane);
    if (inside.length < 3) return [source];
    if (outside.length >= 3) pieces.push(outside);
    remaining = inside;
  }
  return pieces;
}

// The cosine-weighted solid angle is half the oriented spherical edge sum.
// atan2 avoids dividing by the product of the endpoint lengths.
function factor(points: Polygon, normal: Vec3) {
  let integral = 0;
  let a = points[points.length - 1];
  for (const b of points) {
    const n = cross(a, b);
    const length = Math.hypot(...n);
    if (length) integral += (dot(n, normal) / length) * Math.atan2(length, dot(a, b));
    a = b;
  }
  return Math.abs(integral) / (2 * Math.PI);
}

function corners(p: Plane) {
  area(p);
  return {
    vertices: [p.origin, point(p, 1, 0), point(p, 1, 1), point(p, 0, 1)],
    axis: cross(p.u, p.v),
  };
}
function projected(patches: readonly Patch[], blockers: readonly Plane[]) {
  const quads = [...patches, ...blockers].map(corners);
  const emitters = patches.map((p) => ({ normal: direction(p), rgb: reflectedLight(p) }));
  return (origin: Vec3, normal: Vec3) => {
    const cones = quads.map(({ vertices, axis }) => {
      const polygon = vertices.map((v) => offset(v, origin));
      return { polygon, planes: shadow(polygon, axis) };
    });
    const color = [0, 0, 0];
    let coverage = 0;
    for (const [i, emitter] of emitters.entries()) {
      const { polygon } = cones[i];
      if (dot(polygon[0], emitter.normal) >= 0) continue;
      const q = split(polygon, { normal, distance: 0 }).inside;
      if (q.length < 3) continue;
      let pieces = [q];
      for (let j = 0; j < cones.length && pieces.length; j++) {
        if (j !== i) pieces = pieces.flatMap((face) => visible(face, cones[j].planes));
      }
      let weight = 0;
      for (const p of pieces) weight += factor(p, normal);
      coverage += weight;
      for (let c = 0; c < 3; c++) color[c] += weight * emitter.rgb[c];
    }
    return color.map((n) => Math.min(65504, n / Math.max(1, coverage)));
  };
}

export function integrator(
  patches: readonly Patch[],
  blockers: readonly Plane[],
  samples: number,
  method: Integration = "midpoint",
) {
  if (method === "midpoint") return bounce(patches, blockers, samples);
  if (method !== "projected") throw RangeError("Invalid light integration method");
  return projected(patches, blockers);
}
