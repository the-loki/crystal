import assert from "node:assert/strict";
import type { MeshData, Vec3 } from "@crystal/geometry";

function delta(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function cross([x, y, z]: Vec3, [a, b, c]: Vec3): Vec3 {
  return [y * c - z * b, z * a - x * c, x * b - y * a];
}

function dot(a: Vec3, b: Vec3) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

interface Face {
  points: Vec3[];
  normal: Vec3;
  color: Vec3;
  index: number;
  left: number;
  right: number;
}

// Clip the first triangle against all three edge planes of its neighbour.
function area(a: Face, b: Face) {
  let polygon = a.points;
  for (const [i, p] of b.points.entries()) {
    const edge = cross(b.normal, delta(b.points[(i + 1) % 3], p));
    const clipped: Vec3[] = [];
    let u = polygon[polygon.length - 1];
    let start = dot(edge, delta(u, p));
    for (const v of polygon) {
      const end = dot(edge, delta(v, p));
      if (Math.min(start, end) < 0 && Math.max(start, end) >= 0) {
        const t = start / (start - end);
        const [x, y, z] = delta(v, u);
        clipped.push([u[0] + x * t, u[1] + y * t, u[2] + z * t]);
      }
      if (end >= 0) clipped.push(v);
      u = v;
      start = end;
    }
    if (clipped.length < 3) return 0;
    polygon = clipped;
  }
  const [base] = polygon;
  let sum = 0;
  for (let i = 2; i < polygon.length; i++) {
    const n = cross(delta(polygon[i - 1], base), delta(polygon[i], base));
    sum += dot(n, a.normal);
  }
  return sum / 2;
}

/** Measure overlap in square metres. Repeated paint can also be checked on a single prop. */
export function assertDistinctFaces(
  { vertices: v, indices }: MeshData,
  minimumArea = 1,
  paint: "different" | "all" = "different",
) {
  const faces: Face[] = [];
  const at = (k: number): Vec3 => [v[k], v[k + 1], v[k + 2]];
  for (let i = 0; i < indices.length; i += 3) {
    const a = at(indices[i] * 12);
    const b = at(indices[i + 1] * 12);
    const c = at(indices[i + 2] * 12);
    const [x, y, z] = cross(delta(b, a), delta(c, a));
    const length = Math.hypot(x, y, z);
    if (length < 2 * minimumArea) continue;
    faces.push({
      points: [a, b, c],
      normal: [x / length, y / length, z / length],
      color: at(indices[i] * 12 + 8),
      index: i / 3,
      left: Math.min(a[0], b[0], c[0]),
      right: Math.max(a[0], b[0], c[0]),
    });
  }
  const active: Face[] = [];
  const tolerance = 0.001;
  for (const a of faces.sort((a, b) => a.left - b.left)) {
    let count = 0;
    for (const b of active) {
      if (b.right + tolerance < a.left) continue;
      active[count++] = b;
      if (dot(a.normal, b.normal) < 0.99999998) continue;
      if (paint === "different" && a.color.every((x, k) => Math.abs(x - b.color[k]) < 0.01))
        continue;
      if (b.points.some((p) => Math.abs(dot(a.normal, delta(p, a.points[0]))) > tolerance))
        continue;
      const overlap = area(a, b);
      assert.ok(
        overlap < minimumArea,
        `Faces ${a.index} and ${b.index} overlap by ${overlap.toFixed(3)} m² at ${a.points[0]}`,
      );
    }
    active.length = count;
    active.push(a);
  }
}
