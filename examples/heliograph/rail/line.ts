import type { Vec3 } from "@crystal/geometry";
import { ramp } from "../solar/frame.ts";

export const railSites = [
  { id: "west-cut", position: [-5352, 445, -6656] },
  { id: "exchange", position: [-864, 347, -6420] },
] as const;

const start = -5784,
  end = -432,
  step = 4;
function survey(x: number): Vec3 {
  const y = 445 - 98 * ramp(x, -3580, -1300);
  const z = -6656 + 392 * ramp(x, -4630, -2960) - 156 * ramp(x, -2380, -1300);
  return [x, y, z];
}

// Chainage follows the running surface, including the grade. Vehicles and
// bridge sections use the same inverse lookup in both travel directions.
const stations = new Float64Array(1 + (end - start) / step);
for (let i = 1; i < stations.length; i++) {
  const x = start + i * step;
  const [, y, z] = survey(x);
  const [, py, pz] = survey(x - step);
  stations[i] = stations[i - 1] + Math.hypot(step, y - py, z - pz);
}
export const railLength = stations[stations.length - 1];

export function railPoint(distance: number): Vec3 {
  if (!(distance >= 0 && distance <= railLength)) throw RangeError("Outside the railway");
  let lo = 0;
  let hi = stations.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >>> 1;
    if (stations[mid] < distance) lo = mid;
    else hi = mid;
  }
  const t = (distance - stations[lo]) / (stations[hi] - stations[lo]);
  return survey(start + step * (lo + t));
}

export function direction(a: Vec3, b: Vec3): Vec3 {
  const dx = b[0] - a[0],
    dz = b[2] - a[2];
  return [-Math.atan2(b[1] - a[1], Math.hypot(dx, dz)), Math.atan2(dx, dz), 0];
}

export function railFrame(distance: number) {
  const position = railPoint(distance);
  const before = railPoint(Math.max(0, distance - 0.5));
  const after = railPoint(Math.min(railLength, distance + 0.5));
  return { position, rotation: direction(before, after) };
}
