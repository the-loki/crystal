import type { Site } from "./falls.ts";

export type Section = readonly [inland: number, across: number, water: number, radius: number];
export interface Channel extends Site {
  path: readonly Section[];
  salt: boolean;
}

// Hand-surveyed cross sections, from the confluence back up to the seep.
export const channels: readonly Channel[] = [
  {
    id: "narrows",
    x: -10840,
    z: 7816,
    bank: -Math.PI * 0.5,
    salt: false,
    path: [
      [-12, -9, 0.03, 6.4],
      [-5, -5, 0.08, 5.4],
      [0, -2, 0.21, 4],
      [4, -0.51, 1.47, 3.2],
      [8, 0.15, 2.77, 3.4],
      [16, 0, 3.94, 3.8],
      [24, 0.48, 5.83, 4.9],
      [32, 2.97, 6.58, 5.8],
      [40, 0.38, 6.91, 4.3],
      [48, -0.07, 7.56, 3.1],
      [56, -0.27, 11.02, 3.4],
      [64, -6.8, 11.88, 5.3],
      [72, -7.68, 12.12, 4.2],
      [80, -2.41, 12.56, 4.9],
      [88, -0.44, 12.87, 4.1],
      [96, 4.34, 13.15, 5.3],
      [104, 7.7, 13.61, 4.2],
      [112, 7.72, 14.02, 4.86],
      [120, 7.62, 14.33, 4.29],
      [128, 7.26, 14.71, 3.7],
      [136, 2.36, 16.31, 4.26],
      [144, 0.19, 16.82, 5.1],
      [152, -1.9, 17.29, 4.2],
      [160, -7.7, 17.94, 4.5],
      [168, -14.8, 18.38, 3.6],
    ],
  },
  {
    id: "opal",
    x: 2496,
    z: 2880,
    bank: 1.18,
    salt: true,
    path: [
      [-8, -3, 0.027, 11.5],
      [-2, -5, 0.091, 8.2],
      [1, -6.1, 0.61, 6.3],
      [7, -6.8, 2.51, 8.8],
      [13, -5.4, 3.26, 7.2],
      [19, -1.4, 4.87, 5.3],
      [25, 0.54, 6.34, 7.6],
      [31, 2.16, 6.86, 8.4],
      [37, 4.36, 8.92, 6.8],
      [45, 7.48, 10.29, 10.8],
      [51, 7.24, 10.79, 8.3],
      [59, 6.1, 12.56, 6.8],
      [64, 4.58, 13.18, 8.6],
      [71, 1.94, 14.54, 10.1],
      [79, -1.6, 14.94, 6.7],
      [87, -3.4, 15.72, 5.4],
      [98, -6.9, 16.72, 9.4],
      [106, -9.2, 17.13, 10.8],
      [117, -10.8, 17.38, 6.8],
    ],
  },
];

function overlaps(channel: Channel, x: number, z: number, r: number) {
  const dx = x - channel.x,
    dz = z - channel.z;
  if (Math.abs(dx) > 210 + r || Math.abs(dz) > 210 + r) return false;
  const c = Math.cos(channel.bank),
    s = Math.sin(channel.bank);
  const along = c * dx + s * dz,
    across = s * dx - c * dz;
  const path = channel.path;
  for (let i = 1; i < path.length; i++) {
    const [z0, x0, , w0] = path[i - 1],
      [z1, x1, , w1] = path[i];
    const reach = r + Math.max(w0, w1) + 3.1;
    if (along < z0 - reach || along > z1 + reach) continue;
    const a = x1 - x0,
      b = z1 - z0;
    const t = Math.max(0, Math.min(1, ((across - x0) * a + (along - z0) * b) / (a * a + b * b)));
    if ((across - x0 - a * t) ** 2 + (along - z0 - b * t) ** 2 < reach * reach) return true;
  }
  return false;
}

export function allowsCascadePlant(x: number, z: number, r: number) {
  for (const channel of channels) if (overlaps(channel, x, z, r)) return false;
  return true;
}
