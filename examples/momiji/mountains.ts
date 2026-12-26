import type { Vec3 } from "./model.ts";

export function noise(x: number, y: number) {
  const hash = (a: number, b: number) => {
    const v = Math.sin(a * 112.3137 + b * 258.632) * 27421.773;
    return v - Math.floor(v);
  };
  const ease = (a: number) => a * a * (3 - 2 * a);
  const u = Math.floor(x),
    v = Math.floor(y);
  const s = ease(x - u),
    t = ease(y - v);
  const p = hash(u, v) * (1 - s) + hash(u + 1, v) * s;
  const q = hash(u, v + 1) * (1 - s) + hash(u + 1, v + 1) * s;
  return p * (1 - t) + q * t;
}
function crags(x: number, z: number) {
  return (
    noise(x / 19, z / 16) * 0.57 +
    noise(x / 7, z / 9) * 0.27 +
    noise(x / 3, z / 3) * 0.12 +
    noise(x, z) * 0.04
  );
}
const peaks = [
  [-61, -70, 19, 17],
  [-88, -67, 26, 19],
  [-19, -74, 16, 14],
  [26, -74, 18, 24],
  [-55, -33, 14, 20],
  [-21, -46, 11, 16],
  [22, -46, 13, 16],
  [73, -53, 23, 22],
  [32, 3, 14, 18],
  [-43, 16, 19, 27],
  [5, 80, 23, 24],
];
export function height(x: number, z: number) {
  const d = Math.hypot(x * 0.91, z);
  if (d <= 17) return -3;
  const falloff = Math.min(1, (d - 17) / 21);
  let ridge = 0;
  for (const [cx, cz, h, w] of peaks) {
    const slope = Math.hypot(x - cx, z - cz) / w;
    ridge += h * Math.exp(-1.28 * slope * slope);
  }
  const peak = crags(x, z);
  const altitude = Math.min(1, d / 72);
  return -3 + falloff * (3 + peak * 12 * altitude + ridge * (0.277 + peak * 1.163));
}
export function terrainColor(x: number, y: number, z: number, n: Vec3): Vec3 {
  const t = 0.389 + noise(x / 4, z / 6) * 0.47 + y * 0.008;
  const pale = Math.max(0, Math.min(1, (y - 23) * 0.219)) * n[1] ** 3;
  return [0.043 * t + pale * 0.53, 0.113 * t + pale * 0.526, 0.158 * t + pale * 0.507];
}
