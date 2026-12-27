import { randomStream } from "@crystal/core";
import type { Collider } from "../flight/terrain.ts";
import { lakes, type Wetland } from "./placement.ts";

const grovesAt = [
  [0, 4776, 11272, 1.51, 73, 30],
  [0, 5032, 11192, 1.76, 92, 54],
  [0, 5132, 11053, 0.98, 43, 19],
  [0, 5208, 10720, -2.1, 115, 42],
  [0, 5384, 11024, 1.86, 93, 42],
  [0, 5480, 10968, -0.78, 59, 27],
  [0, 5608, 10776, 0.87, 73, 38],
  [0, 5944, 11680, 2.46, 82, 37],
  [0, 6232, 11592, 2.07, 61, 19],
  [0, 6376, 11368, -0.83, 105, 47],
  [0, 6120, 11264, -0.42, 61, 24],
  [0, 6312, 11056, 2.18, 96, 41],
  [0, 5896, 11128, -0.73, 93, 43],
  [0, 5856, 10608, 1.64, 114, 67],
  [0, 5960, 10184, -0.58, 176, 64],
  [0, 6152, 10216, -1.22, 73, 35],
  [0, 5224, 11848, 2.21, 59, 26],
  [2, 6696, 10792, -1.31, 93, 51],
  [2, 6968, 10968, -1.96, 55, 23],
  [2, 7160, 11208, 2.6, 48, 26],
  [2, 7752, 10328, -1, 117, 49],
  [2, 8256, 10304, -1.34, 46, 21],
  [2, 8024, 10776, 1.33, 109, 39],
  [5, 5592, 12088, 2.01, 66, 32],
  [5, 5864, 12024, 2.29, 87, 28],
  [5, 6024, 11856, -1.13, 78, 22],
] as const;

export interface Palm {
  x: number;
  y: number;
  z: number;
  lake: number;
  size: number;
  span: number;
  bend: number;
  yaw: number;
  fan: boolean;
  tint: number;
}

function bank(wet: Wetland, index: number, x: number, z: number, dx: number, dz: number) {
  const level = lakes[index].level;
  let lo = -33,
    hi = 37;
  if (
    wet.levelAt(x + dx * lo, z + dz * lo) !== level ||
    wet.terrain(x + dx * hi, z + dz * hi) <= level
  )
    return NaN;
  for (let i = 0; i < 7; i++) {
    const m = 0.5 * (lo + hi);
    if (wet.terrain(x + dx * m, z + dz * m) < level) lo = m;
    else hi = m;
  }
  return hi;
}

function stand(
  wet: Wetland,
  row: Palm[],
  [lake, x0, z0, angle, length, goal]: (typeof grovesAt)[number],
) {
  const dx = Math.cos(angle),
    dz = Math.sin(angle);
  const rng = randomStream(32771 * x0 + z0);
  const style = rng() * 0.66 + 0.19;
  const shape = rng() * 0.47 + 0.63;
  const patch = Array.from({ length: Math.ceil(length / 14) }, () => [
    length * (rng() - 0.5) * 1.7,
    3.1 + rng() ** 1.75 * 26,
  ]);
  const n = row.length;
  for (let i = 0; i < goal * 6 && row.length - n < goal; i++) {
    const [center, inland] = patch[i % patch.length];
    const u = center + 17 * (rng() - rng()) + 9 * (rng() - 0.5);
    const a = x0 + dz * u,
      b = z0 - dx * u;
    const shore = bank(wet, lake, a, b, dx, dz);
    if (!Number.isFinite(shore)) continue;
    const v = shore + Math.max(1.33, inland + (rng() - rng()) * 14);
    const x = a + dx * v,
      z = b + dz * v;
    const y = wet.terrain(x, z);
    const depth = y - lakes[lake].level;
    if (depth < 0.247 || depth > 9.3 || wet.levelAt(x, z) > 0) continue;
    const tall = rng(),
      fan = rng() < style;
    const size = 5.7 + (6.27 + 8.91 * shape) * tall ** 1.19;
    const space = 2.79 + 0.093 * size;
    if (row.some((t) => (x - t.x) ** 2 + (z - t.z) ** 2 < space ** 2)) continue;
    const yaw = Math.PI - angle + 2.94 * (rng() - rng());
    const bend = 0.018 + 0.232 * rng() ** 2;
    const span = 4.83 + size * (fan ? 0.531 : 0.66) + 2.74 * rng();
    row.push({ x, y, z, size, span, lake, yaw, bend, fan, tint: rng() });
  }
}

export function groves(wet: Wetland) {
  const palms: Palm[] = [];
  for (const site of grovesAt) stand(wet, palms, site);
  return palms;
}

export function palmHulls(wet: Wetland): readonly Collider[] {
  const hulls: Collider[] = [];
  for (const { x, y, z, size, span, bend, yaw } of groves(wet)) {
    if (size < 9.3) continue;
    const height = 0.78 * size;
    const travel = bend * height;
    const radius = span * 0.024;
    const parts = travel > 1.45 ? 2 : 1;
    for (let i = 0; i < parts; i++) {
      const f = (i + 0.5) / parts;
      const u = travel * f;
      hulls.push({
        center: [x + Math.cos(yaw) * u, y + height * f, z - Math.sin(yaw) * u],
        size: [radius * 2 + travel / parts, height / parts, radius * 2],
        yaw,
      });
    }
  }
  return hulls;
}
