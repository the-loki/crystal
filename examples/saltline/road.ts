import type { BodyOptions, MeshShape, Vec3 } from "@crystal/physics";

export const courseLength = 1840;
export const laneWidth = 4.4;
export const halfWidth = 7.85;
export const bridge = [470, 822] as const;
export const roadStart = -160;
export const roadEnd = 2240;

export interface RoadPoint {
  x: number;
  y: number;
  z: number;
  yaw: number;
  grade: number;
  bend: number;
  bank: number;
}

const bearings = [
  [roadStart, -0.09],
  [24, -0.09],
  [194, 0.32],
  [456, -0.56],
  [836, -0.56],
  [1152, 0.55],
  [1396, -0.28],
  [1590, 0.19],
  [1818, -0.35],
  [roadEnd + 1, -0.35],
];
const elevations = [
  [roadStart, 49],
  [0, 49],
  [460, 22],
  [646, 25],
  [832, 22],
  [1064, 12],
  [1330, 28],
  [1760, 6.8],
  [roadEnd + 1, 6.8],
];

function sample(points: number[][], s: number, quintic = false) {
  let i = 0;
  while (points[i + 1][0] < s) i++;
  const [start, a] = points[i],
    [end, b] = points[i + 1];
  const t = (s - start) / (end - start);
  const factor = quintic ? t * t * t * (10 + t * (6 * t - 15)) : t * t * (3 - 2 * t);
  const slope = quintic ? 30 * t * t * (1 - t) * (1 - t) : 6 * t * (1 - t);
  return [a + (b - a) * factor, ((b - a) * slope) / (end - start)];
}

function centerline() {
  const points: RoadPoint[] = [];
  let x = 0,
    z = 0,
    previous = bearings[0][1];
  for (let d = roadStart; d <= roadEnd; d++) {
    const [yaw, bend] = sample(bearings, d, true);
    const [y, grade] = sample(elevations, d);
    if (d > roadStart) {
      const middle = (yaw + previous) * 0.5;
      x += Math.sin(middle);
      z += Math.cos(middle);
    }
    points.push({ x, y, z, yaw, grade, bend, bank: -16 * bend });
    previous = yaw;
  }
  const origin = { ...points[-roadStart] };
  for (const p of points) {
    p.x -= origin.x;
    p.z -= origin.z;
  }
  return points;
}

const line = centerline();

export function road(distance: number): RoadPoint {
  const s = Math.max(roadStart, Math.min(roadEnd, distance)) - roadStart;
  const i = Math.floor(s),
    a = line[i],
    t = s - i;
  if (!t) return a;
  const b = line[i + 1];
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
    yaw: a.yaw + (b.yaw - a.yaw) * t,
    grade: a.grade + (b.grade - a.grade) * t,
    bend: a.bend + (b.bend - a.bend) * t,
    bank: a.bank + (b.bank - a.bank) * t,
  };
}

// Cars face +Z. A positive offset is the driver's left, towards the mountains.
export function offset(p: RoadPoint, lane = 0, height = 0): Vec3 {
  return [p.x + lane * Math.cos(p.yaw), p.y + height + lane * p.bank, p.z - lane * Math.sin(p.yaw)];
}
export function trackPosition(distance: number, lane = 0, height = 0): Vec3 {
  return offset(road(distance), lane, height);
}

export function distanceToRoad([x, , z]: Vec3, distance: number) {
  const p = road(distance);
  return (x - p.x) * Math.cos(p.yaw) - (z - p.z) * Math.sin(p.yaw);
}

// Z is monotone. Project along the tangent to resolve the banked lane's Z offset.
export function station([x, , z]: Vec3, hint?: number) {
  let d = hint;
  if (d === undefined) {
    let lo = 0,
      hi = line.length - 1;
    while (hi - lo > 1) {
      const mid = (hi + lo) >> 1;
      if (line[mid].z <= z) lo = mid;
      else hi = mid;
    }
    d = lo + roadStart;
  }
  for (let i = 0; i < 5; i++) {
    const p = road(d);
    const change = (x - p.x) * Math.sin(p.yaw) + (z - p.z) * Math.cos(p.yaw);
    d = Math.min(roadEnd, Math.max(roadStart, d + change));
    if (Math.abs(change) < 1e-5) break;
  }
  return d;
}

function collider(walls: boolean): MeshShape {
  const count = roadEnd - roadStart + 1;
  const stride = walls ? 4 : 2;
  const positions = new Float32Array(3 * count * stride);
  const indices = new Uint32Array(3 * (count - 1) * stride);
  let cursor = 0;
  for (let i = 0; i < count; i++) {
    const p = line[i];
    const v = i * stride;
    for (const sign of [-1, 1]) {
      const n = v + (sign > 0 ? stride / 2 : 0);
      const side = halfWidth * sign;
      if (walls) {
        positions.set(offset(p, side, sign > 0 ? -0.1 : 1.4), n * 3);
        positions.set(offset(p, side, sign > 0 ? 1.4 : -0.1), n * 3 + 3);
      } else positions.set(offset(p, side), n * 3);
    }
    if (i + 1 === count) break;
    for (let a = v; a < v + stride; a += 2) {
      const b = a + stride;
      indices.set([a, b, a + 1, a + 1, b, b + 1], cursor);
      cursor += 6;
    }
  }
  return { type: "mesh", positions, indices };
}

export function roadBodies(deck: number, rails: number): BodyOptions[] {
  return [
    { id: deck, motion: "static", position: [0, 0, 0], friction: 1.45, shape: collider(false) },
    {
      id: rails,
      motion: "static",
      position: [0, 0, 0],
      friction: 0.035,
      restitution: 0.07,
      shape: collider(true),
    },
  ];
}
