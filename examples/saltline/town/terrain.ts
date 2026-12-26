import type { Vec3 } from "@crystal/renderer";
import { road, trackPosition } from "../road.ts";

export function terrace(d: number, lane: number) {
  const { y, bank } = road(d);
  if (lane <= -10) return y - 10 * bank + 0.05 * (lane + 10);
  if (lane <= 10) return y + lane * bank;
  // Shelves span 16 m. Each 3 m bank joins the flat plots before the next street.
  const run = Math.max(0, lane - 24);
  const t = Math.min(1, (run % 16) / 3);
  const levels = Math.floor(run / 16) + t * t * (3 - 2 * t);
  return y + 10 * bank + (lane - 10) * 0.019 + levels * 7.2;
}

// The upper two streets continue along world X, matching the coastline on inside bends.
export const parallelEnd = 119;
export function terracePoint(d: number, lane: number, lift = 0): Vec3 {
  const offset = Math.min(lane, parallelEnd);
  const [x, , z] = trackPosition(d, offset);
  return [x + (lane - offset), terrace(d, lane) + lift, z];
}
