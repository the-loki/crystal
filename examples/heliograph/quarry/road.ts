import { surface, transform, type Vec2 } from "@crystal/geometry";
import { haulPoint, quarrySite } from "./terrain.ts";
import type { Yard } from "./yard.ts";

const [cx, , cz] = quarrySite;
export const margin = 11.7;
export interface Station {
  x: number;
  z: number;
  dx: number;
  dz: number;
  metres: number;
  lane: number;
}

function approach(a: Vec2, b: Vec2, c: Vec2, d: Vec2, n: number) {
  return Array.from({ length: n + 1 }, (_, i): Vec2 => {
    const t = i / n,
      l = 1 - t;
    const sample = (axis: number) =>
      a[axis] * l * l * l + 3 * b[axis] * l * l * t + 3 * c[axis] * l * t * t + d[axis] * t * t * t;
    return [sample(0), sample(1)];
  });
}

export function course() {
  const path = Array.from({ length: 1441 }, (_, i): Vec2 => {
    const [x, z] = haulPoint(i / 1440);
    return [x - cx, z - cz];
  });
  const lower = approach([98, -293], [183, -293], [253, -238], path[0], 42);
  const upper = approach(path[path.length - 1], [-733, 1803], [-933, 1810], [-933, 2168], 64);
  const points = [...lower.slice(0, -1), ...path, ...upper.slice(1)];
  let metres = 0;
  const stations = points.map(([x, z], i): Station => {
    const [x0, z0] = points[Math.max(i - 1, 0)];
    const [x1, z1] = points[Math.min(i + 1, points.length - 1)];
    const ds = Math.hypot(x1 - x0, z1 - z0);
    metres += Math.hypot(x - x0, z - z0);
    return { x, z, dx: (x1 - x0) / ds, dz: (z1 - z0) / ds, metres, lane: 9.26 };
  });
  for (const p of stations) {
    const widen = Math.max(0, 1 - Math.min(p.metres, metres - p.metres) / 116);
    p.lane += 9.68 * widen * widen * (3 - 2 * widen);
  }
  return stations;
}

export function offset(p: Station, across: number, along = 0): Vec2 {
  return [p.x + across * p.dz + along * p.dx, p.z - across * p.dx + along * p.dz];
}

function apron(p: Station, along: number) {
  const [x, z] = offset(p, 0, along);
  return { ...p, x, z, metres: p.metres + along };
}

export function cover(v: number) {
  return Math.abs(v) > 0.98 ? -0.16 : 0.17 + 0.298 * (1 - v * v);
}

export function roadbed(path: Station[], height: (x: number, z: number) => number) {
  const points = [apron(path[0], -34), ...path, apron(path[path.length - 1], 34)];
  const across = [-1, -0.902, -0.684, -0.266, 0, 0.266, 0.684, 0.902, 1];
  const data = surface(points.length - 1, across.length - 1, (u, v) => {
    const p = points[Math.round(u * (points.length - 1))];
    const b = across[Math.round(v * (across.length - 1))];
    const [x, z] = offset(p, b * (p.lane + margin));
    return [x, height(x, z) + cover(b), z];
  });
  for (let i = 0; i < data.vertices.length; i += 12) {
    const index = i / 12;
    data.vertices[i + 6] = points[index % points.length].metres;
    data.vertices[i + 7] = across[Math.floor(index / points.length)];
  }
  return data;
}

export function haulRoad(yard: Yard) {
  const path = course();
  const mesh = roadbed(path, (x, z) => yard.ground(x, z)[1]);
  yard.add(mesh, [{ model: transform([cx, 0, cz]) }], { variant: 1301, shadow: false });
  return path;
}
