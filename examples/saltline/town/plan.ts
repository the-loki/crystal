import type { Plant } from "@crystal/flora";
import type { Vec3 } from "@crystal/renderer";
import { road } from "../road.ts";
import { garden } from "./piazza.ts";
import { parallelEnd, terracePoint as position } from "./terrain.ts";

export const boroughs = [
  {
    start: -60,
    end: 206,
    rows: 9,
    right: [
      [-57, -12],
      [42, 84],
      [126, 153],
    ],
  },
  { start: 858, end: 1120, rows: 9, right: [[900, 1054]] },
  {
    start: 1430,
    end: 1990,
    rows: 8,
    right: [
      [1610, 1653],
      [1691, 1746],
    ],
  },
] as const;

export const homes = [
  "casa",
  "lemon",
  "coral",
  "sea",
  "ochre",
  "loggia",
  "hotel",
  "villa",
  "rosa",
] as const;
export type Kind =
  (typeof homes)[number] | "bar" | "deck" | "church" | "tower" | "palace" | "cinema";
export interface Parcel {
  type: Kind;
  region: number;
  d: number;
  lane: number;
  position: Vec3;
  yaw: number;
  width: number;
  depth: number;
  scale: number;
}

function random(seed: number) {
  let x = seed;
  return (low = 0, high = 1) => {
    x = (Math.imul(1664525, x) + 1013904223) >>> 0;
    return low + (high - low) * (x / 4294967296);
  };
}

type Rng = ReturnType<typeof random>;
function lot(
  type: Kind,
  region: number,
  d: number,
  lane: number,
  width: number,
  depth: number,
  scale = 1,
): Parcel {
  const p = road(d);
  const compression = Math.max(0.32, 1 - p.bend * Math.min(lane, parallelEnd));
  const step = Math.min(1.04, 0.22 + (Math.abs(p.grade) * width * 0.54) / compression);
  return {
    type,
    region,
    d,
    lane,
    width,
    depth,
    position: position(d, lane, step),
    yaw: p.yaw - (Math.sign(lane) * Math.PI) / 2,
    scale,
  };
}

function house(region: number, row: number, rng: Rng): Kind {
  if (region === 2 && row <= 2 && rng() < 0.47) return rng() < 0.61 ? "hotel" : "loggia";
  if (row === 0 && rng() < 0.33) return rng() < 0.62 ? "lemon" : "coral";
  return homes[Math.floor(rng() * homes.length)];
}

function planting(plants: Plant[], parcel: Parcel, row: number, rng: Rng) {
  const {
    d,
    lane,
    type,
    width,
    depth,
    yaw,
    scale,
    position: [x, y, z],
  } = parcel;
  if (row < 2 && type !== "deck" && rng() < 0.64) {
    if (row < 0) return;
    const spread = width * 0.334;
    const side = depth * 0.64;
    plants.push({
      kind: "ivy",
      position: [
        x + side * Math.sin(yaw) - spread * Math.cos(yaw),
        y + 4.15 * scale,
        z + side * Math.cos(yaw) + spread * Math.sin(yaw),
      ],
      height: rng(0.88, 1.88),
      yaw,
    });
  }
  if (lane < 0) return;
  const shrub = lane - depth * 0.5 - 1.15;
  if (row > 0 || rng() < 0.37)
    plants.push({
      kind: "shrub",
      position: position(d - width * 0.25, shrub, 0.135),
      height: rng(0.54, 1.25),
    });
  if (row === 0)
    for (let i = 0; i < 4; i++)
      plants.push({
        kind: "lavender",
        position: position(d + i * 0.5 - width * 0.45, shrub - 0.11, 0.134),
        height: rng(0.32, 0.57),
      });
}

// Accumulate the shorter parallel edge of a street. Lots retain meter widths in tight bends.
function interval(start: number, end: number, lane: number, width: number) {
  let s = start;
  let remaining = width;
  let center = start;
  while (s < end && remaining > 0) {
    const k = road(s).bend;
    const stretch = 1 - k * Math.min(parallelEnd, lane + Math.sign(k) * 5.45);
    if (stretch < 0.32) return;
    const segment = Math.min(1, remaining / stretch);
    if (remaining >= width * 0.5 && remaining - segment * stretch < width * 0.5)
      center = s + (remaining - width * 0.5) / stretch;
    remaining -= segment * stretch;
    s += segment;
    if (remaining < 1e-7) break;
  }
  if (s <= end && remaining < 1e-7) return { center, end: s };
}

function street(
  parcels: Parcel[],
  plants: Plant[],
  region: number,
  row: number,
  start: number,
  end: number,
) {
  const rng = random(6917 + region * 42191 + row * 107 + start);
  const lane = row < 0 ? -18.7 : 18.92 + row * 16;
  let d = start + rng(0, 2.75);
  while (d < end) {
    const width = rng(row === 0 ? 9.7 : 8.4, region === 2 ? 14.8 : 12.75);
    const lotSize = interval(d, end, lane, width + 0.94);
    if (!lotSize) {
      d += 2;
      continue;
    }
    const c = lotSize.center;
    d = lotSize.end;
    if (region === 1 && row >= 0 && row <= 2 && c > 948 && c < 1023) continue;
    if (rng() < 0.135 + Math.max(0, row) * 0.016) {
      plants.push({
        kind: row < 0 ? "palm" : rng() < 0.52 ? "pine" : "cypress",
        position: position(c, lane),
        height: row < 0 ? rng(4, 6) : rng(5.8, 11),
      });
      continue;
    }
    const type = row < 0 ? (rng() < 0.58 ? "deck" : "bar") : house(region, row, rng);
    const parcel = lot(
      type,
      region,
      c,
      lane + rng(-0.35, 0.24),
      width,
      rng(7.78, 9.37),
      row >= 2 ? rng(0.779, 1.34) : rng(0.93, 1.1),
    );
    // Reserve adjoining frontage plots without shifting the next street's seed.
    const reserved = row === 0 && ((c > 1635 && c < 1676) || (c > 6 && c < 33));
    if (!reserved) parcels.push(parcel);
    planting(reserved ? [] : plants, parcel, row, rng);
  }
}

export function survey() {
  const parcels: Parcel[] = [];
  const plants: Plant[] = [];
  for (const [region, district] of boroughs.entries()) {
    const { rows, start, end, right } = district;
    for (let row = 0; row < rows; row++) street(parcels, plants, region, row, start, end);
    for (const [a, b] of right) street(parcels, plants, region, -1, a, b);
  }
  parcels.push(
    lot("cinema", 0, 18.8, 19.681, 22.531, 9.174),
    lot("palace", 2, 1655.2, 19.65, 35.53, 9.21),
    lot("church", 1, 990, 34.73, 19.5, 9.45),
    lot("tower", 1, 970, 19.1, 8.6, 8.35, 1.23),
  );
  garden(plants);
  for (const d of [958, 964, 976, 1004, 1012, 1018])
    for (const lane of [29, 42])
      plants.push({ kind: "cypress", position: position(d, lane), height: 9.1 });
  for (const p of parcels) {
    if (p.lane < 0 || p.type === "tower" || p.type === "church") continue;
    const edge = p.lane - p.depth * 0.5;
    const d =
      p.d + (p.width * 0.45) / Math.max(0.4, 1 - road(p.d).bend * Math.min(p.lane, parallelEnd));
    if (p.lane < 23 && Math.floor(d) % 5 === 0) {
      const lane = edge - 2.1;
      plants.push({
        kind: "palm",
        position: position(d, lane, 0.11),
        height: 5.28 + 0.93 * Math.cos(d),
      });
    }
    if (p.lane > 28 && Math.sin(p.d * 0.219 + p.lane * 0.07) > 0.46) {
      plants.push({
        kind: "pine",
        position: position(p.d, edge - 2.061, 0.077),
        height: 9.688 + 3.014 * Math.sin(p.d * 3.114),
      });
    }
    if (p.lane > 22 && Math.sin(d * 0.32) > -0.08) {
      plants.push({
        kind: "cypress",
        position: position(d, edge - 1.31, 0.08),
        height: 11.261 + 3.712 * Math.sin(d),
      });
    }
  }
  return { parcels, plants };
}
