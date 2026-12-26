import { islandElevation, islets } from "./islands.ts";
import { coastPoint } from "./riviera.ts";
import { roadEnd, roadStart, trackPosition } from "./road.ts";
import { pylons } from "./viaduct.ts";

export const surfReach = 24;
type Stamp = (x: number, z: number) => void;

function islandRim(stamp: Stamp) {
  for (const island of islets) {
    if (island.height > 130 || island.x + island.rx * 1.25 < -640) continue;
    const steps = Math.ceil(3.4 * Math.max(island.rx, island.rz));
    for (let i = 0; i < steps; i++) {
      const a = (i * 2 * Math.PI) / steps;
      const dx = Math.cos(a) * island.rx,
        dz = Math.sin(a) * island.rz;
      let low = 0.57,
        high = 1.23;
      for (let j = 0; j < 8; j++) {
        const r = (low + high) * 0.5;
        if (islandElevation(island, island.x + dx * r, island.z + dz * r) > 0) low = r;
        else high = r;
      }
      stamp(island.x + dx * high, island.z + dz * high);
    }
  }
}

function mainland(stamp: Stamp) {
  for (let d = roadStart; d < roadEnd; d += 1.5) {
    let lo = -89,
      hi = -8;
    if (coastPoint(d, hi)[1] < 0) continue;
    for (let j = 0; j < 8; j++) {
      const u = (hi + lo) * 0.5;
      if (coastPoint(d, u)[1] < 0) lo = u;
      else hi = u;
    }
    const [x, , z] = coastPoint(d, lo);
    stamp(x, z);
  }
  for (const pylon of pylons) {
    for (const sign of [-1, 1]) {
      for (let u = -15; u <= 15; u++) {
        const [x, , z] = trackPosition(pylon + sign * 5.1, u);
        stamp(x, z);
      }
      for (let j = 0; j < 28; j++) {
        const a = (j * Math.PI) / 14;
        const [x, , z] = trackPosition(
          pylon + 5.35 * Math.cos(a),
          sign * 12.75 + 5.35 * Math.sin(a),
        );
        stamp(x, z);
      }
    }
  }
}

function nearest(values: number[], v: number) {
  let a = 0,
    b = values.length;
  while (a < b) {
    const m = (a + b) >>> 1;
    if (values[m] < v) a = m + 1;
    else b = m;
  }
  return a;
}

// The green channel tracks distance. A west-to-east sweep bakes the wind shadow into blue.
export function surfMap(x: number[], z: number[]) {
  const distance = new Float32Array(x.length * z.length).fill(surfReach ** 2);
  function stamp(u: number, v: number) {
    const left = nearest(x, u - surfReach),
      top = nearest(z, v - surfReach);
    for (let i = left; i < x.length && x[i] <= u + surfReach; i++) {
      const dx = (x[i] - u) ** 2;
      const base = i * z.length;
      for (let j = top; j < z.length && z[j] <= v + surfReach; j++) {
        const d = dx + (z[j] - v) ** 2;
        if (d < distance[base + j]) distance[base + j] = d;
      }
    }
  }
  mainland(stamp);
  islandRim(stamp);
  const exposure = new Float32Array(distance.length);
  const upstream = new Float32Array(z.length).fill(-1e6);
  for (let i = 0; i < x.length; i++) {
    for (let j = 0; j < z.length; j++) {
      const k = i * z.length + j;
      exposure[k] = 0.28 + 0.72 * Math.min(1, (x[i] - upstream[j]) / 81);
      const d = Math.sqrt(distance[k]);
      if (d < 2.4) upstream[j] = x[i];
      distance[k] = d / surfReach;
    }
  }
  return { distance, exposure };
}
