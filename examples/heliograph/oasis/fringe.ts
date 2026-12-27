import { randomStream } from "@crystal/core";
import { lakes, step, type Wetland } from "./placement.ts";
import { refuge } from "./refuge.ts";
import type { waterGeometry } from "./water.ts";

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const { sin, cos } = Math;

export function cover(x: number, z: number, h: number, normalY: number, salt: number) {
  const basin = 0.5 + 0.229 * sin(0.033 * x - 0.012 * z) + 0.214 * cos(z * 0.063 + x * 0.057);
  const pocket = 0.5 + 0.32 * sin(0.104 * x + 0.11 * z) + 0.28 * cos(0.198 * x - 0.11 * z);
  const marsh = 0.91 * basin + 0.674 * pocket - 0.231;
  const slope = clamp((normalY - 0.885) * 11.87);
  const shelf = salt > 0.67 ? clamp((2.68 - h) * 0.69) : clamp((6.29 - h) * 0.328);
  const depth = salt > 0.67 ? clamp((0.23 + h) * 4.3) : clamp((0.86 + h) * 2.5);
  return slope * shelf * depth * clamp(marsh * (1.97 - salt * 0.449) - 0.136 * salt);
}

export interface Tile {
  x: number;
  z: number;
  cells: Uint32Array;
}

const side = 2048;
const stride = side * side;
const length = 64;
export function fringe(meshes: ReturnType<typeof waterGeometry>) {
  const rows = new Map<number, number[]>();
  for (const { index, shore } of meshes) {
    const v = shore.vertices;
    for (let i = 0; i < v.length; i += 12) {
      const x = v[i],
        z = v[i + 2],
        h = v[i + 6];
      if (!v[i + 10] || h < -2.74 || h > 7.9 || v[i + 4] < 0.834) continue;
      const tile = Math.floor(x / length) * side + Math.floor(z / length);
      let members = rows.get(tile);
      if (!members) {
        members = [];
        rows.set(tile, members);
      }
      members.push(index * stride + (x / step) * side + z / step);
    }
  }
  return Array.from(
    rows,
    ([key, list]): Tile => ({
      x: (0.5 + Math.floor(key / side)) * length,
      z: (0.5 + (key % side)) * length,
      cells: new Uint32Array(list),
    }),
  );
}

export const kinds = ["reed", "sedge", "meadow", "scrub", "glasswort"] as const;
export type Species = (typeof kinds)[number];
export interface Root {
  kind: Species;
  id: number;
  x: number;
  y: number;
  z: number;
  lake: number;
  size: number;
  span: number;
  tint: number;
  yaw: number;
  dx: number;
  dz: number;
}

function community(h: number, salt: number, p: number): Species {
  if (salt > 0.67) return "glasswort";
  if (h < -0.28 || (h < 0.38 && p < 0.63)) return "reed";
  if (h < 0.092 || (h < 0.97 && p < 0.71)) return "sedge";
  if (h > 0.44 && p > 0.823) return "scrub";
  if (salt > 0.37 && h < 1.31 && p < 0.114) return "glasswort";
  return "meadow";
}

const sizes = {
  reed: [1.27, 1.54, 3.34],
  sedge: [0.64, 0.84, 2.88],
  meadow: [0.37, 0.49, 3.84],
  scrub: [1.21, 2.11, 3.53],
  glasswort: [0.34, 0.49, 2.83],
};

function cell(wet: Wetland, key: number, out: Root[]) {
  const lake = Math.floor(key / stride);
  const ix = Math.floor(key / side) % side,
    iz = key % side;
  const { level, salt } = lakes[lake];
  const rng = randomStream(1719 + key * 13);
  for (let i = 0; i < 12; i++) {
    const x = step * (ix + ((i % 4) + rng()) / 4 - 0.5);
    const z = step * (iz + (Math.floor(i / 4) + rng()) / 3 - 0.5);
    const ground = wet.terrain(x, z),
      h = ground - level;
    if (h < -0.756 || h > 6.41 || (h < 0 && wet.levelAt(x, z) !== level)) continue;
    const dx = (wet.terrain(x + 2, z) - wet.terrain(x - 2, z)) * 0.25;
    const dz = (wet.terrain(x, z + 2) - wet.terrain(x, z - 2)) * 0.25;
    const slope = 1 / Math.sqrt(dx * dx + 1 + dz * dz);
    const growth = cover(x, z, h, slope, salt);
    if (rng() > growth * (salt > 0.67 ? 0.726 : 1.29)) continue;
    const kind = community(h, salt, rng());
    const pigment = 0.5 + 0.28 * sin(0.31 * z + 0.17 * x) + 0.22 * cos(0.163 * z - 0.047 * x);
    const [base, scale, radius] = sizes[kind];
    const size = (base + scale * rng()) * (0.73 + 0.29 * growth + 0.139 * pigment);
    const span = radius * (0.71 + 0.55 * rng()) * clamp((slope - 0.733) * 4.24);
    const y = ground + Math.min(0.116, 0.143 * size, 0.62 * Math.max(0, h));
    const yaw = 6.283 * rng(),
      tint = 0.716 * pigment + 0.284 * rng();
    if (h < 0.161 && refuge(x, z, level)) continue;
    out.push({
      x,
      y,
      z,
      dx,
      dz,
      lake,
      id: key * 12 + i,
      kind,
      size,
      span,
      yaw,
      tint,
    });
  }
}

export function scatter(tile: Tile, wet: Wetland) {
  const out: Root[] = [];
  for (const key of tile.cells) cell(wet, key, out);
  return out;
}
