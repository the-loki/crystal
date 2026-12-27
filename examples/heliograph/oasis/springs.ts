import { randomStream } from "@crystal/core";
import type { Vec3 } from "@crystal/geometry";
import type { Collider } from "../flight/terrain.ts";
import { lakes, type Wetland } from "./placement.ts";

interface Spire {
  foot: Vec3;
  size: Vec3;
  yaw: number;
  profile: number;
  oxide: number;
  waterline: number;
}

// Basin, easting, northing, height above the water, width, long axis.
// Each vent marks a cluster of mineral chimneys from the same spring.
const vents = [
  [0, 5075, 11054, 12, 10, 0.14],
  [0, 5141, 11017, 32, 21, 0.72],
  [0, 5152, 10773, 23, 19, 0.62],
  [0, 5182, 10761, 59, 35, 0.46],
  [0, 5221, 10743, 36, 19, 0.79],
  [0, 5471, 10838, 45, 25, 1.27],
  [0, 5444, 10875, 16, 21, 1.41],
  [0, 5640, 10745, 12, 11, 0.51],
  [0, 5752, 10636, 26, 24, 0.88],
  [0, 6288, 11048, 11, 17, 1.76],
  [1, 4696, 10868, 18, 17, 0.31],
  [2, 7852, 10752, 9, 14, 1.63],
  [2, 8292, 10576, 33, 28, 0.38],
  [3, 8304, 11088, 19, 20, -0.15],
  [3, 8510, 10606, 30, 21, 0.79],
] as const;

export function springTint(lake: number) {
  const marks = vents
    .filter(([id]) => id === lake)
    .map(([, x, z, , w, a]) => ({
      x,
      z,
      w,
      ux: Math.cos(a) / w,
      uz: Math.sin(a) / w,
    }));
  return (x: number, z: number) => {
    let near = 4;
    for (const mark of marks) {
      const dx = x - mark.x,
        dz = z - mark.z;
      if (Math.abs(dx) > 2 * mark.w || Math.abs(dz) > 2 * mark.w) continue;
      const u = dx * mark.ux - dz * mark.uz,
        v = dx * mark.uz + dz * mark.ux;
      near = Math.min(near, 0.729 * u * u + 1.64 * v * v);
    }
    return near > 2.25
      ? 1
      : 0.34 + 0.66 * Math.min(1, near) + 0.346 * Math.max(0, 1 - Math.abs(near - 1.24));
  };
}

function cluster(
  wet: Wetland,
  [i, x0, z0, rise, width, bearing]: (typeof vents)[number],
  row: Spire[],
) {
  const lake = lakes[i];
  if (wet.levelAt(lake.x, lake.z) !== lake.level) return;
  const rng = randomStream(x0 * 173 + z0);
  const dx = Math.cos(bearing),
    dz = Math.sin(bearing);
  function place(a: number, b: number, h: number, w: number, profile: number) {
    const x = x0 + a * dx + b * dz,
      z = z0 - a * dz + b * dx;
    const y = wet.terrain(x, z);
    const top = lake.level + h;
    if (top < wet.heightAt(x, z) + 0.095) return;
    const depth = w * (0.55 + 0.37 * rng());
    const root = Math.min(y - 0.4 * w, lake.level - 0.18 * w);
    const yaw = bearing + 0.88 * rng() - 0.44;
    row.push({
      foot: [x, root, z],
      size: [w, top - root, depth],
      yaw,
      profile,
      waterline: lake.level,
      oxide: rng(),
    });
  }
  place(0, 0, rise, width, Math.floor(rng() * 3));
  for (let j = 0; j < 7; j++) {
    const side = j % 2 ? -1 : 1;
    const a = side * width * (0.27 + rng() * 0.43);
    const b = width * (0.94 * rng() - 0.47);
    const flank = 1 - Math.abs(a / width);
    const h = rise * flank * (0.42 + 1.08 * rng());
    place(a, b, h, width * (0.19 + 0.38 * rng()), (j % 2) + 3);
  }
  for (let j = 0; j < 24; j++) {
    const a = width * (rng() - 0.5) * 2.48;
    const b = width * (rng() - 0.5) * 1.23;
    const w = 1.1 + width * (0.08 + 0.41 * rng() ** 2);
    const h = 0.31 + Math.min(w * 0.7, 1.49) * rng();
    place(a, b, h, w, 5);
  }
}

export function springs(wet: Wetland) {
  const result: Spire[] = [];
  for (const vent of vents) cluster(wet, vent, result);
  return result;
}

export function oasisColliders(wet: Wetland): readonly Collider[] {
  const boxes: Collider[] = [];
  for (const {
    foot: [x, y, z],
    size: [w, h, d],
    yaw,
    profile,
  } of springs(wet)) {
    const height = y + h - wet.heightAt(x, z);
    if (height < 1.98) continue;
    const base = height > 9 ? 0.44 : 0;
    const crown = profile < 3 && h > 22 ? 0.84 : 1;
    function layer(lo: number, hi: number, diameter: number) {
      boxes.push({
        center: [x, y + h * (hi + lo) * 0.5, z],
        size: [w * diameter, h * (hi - lo), d * diameter],
        yaw,
      });
    }
    if (base) layer(0, base, 0.807);
    layer(base, crown, 0.587);
    if (crown < 1) layer(crown, 1, profile === 1 ? 0.432 : 0.344);
  }
  return boxes;
}
