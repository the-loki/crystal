import { randomStream } from "@crystal/core";
import { transform, type Vec3 } from "@crystal/geometry";
import type { Collider, HeightAt } from "../flight/terrain.ts";
import { archStone, bridgeLimits, fin, shale } from "./strata.ts";

export const heading = -0.68;
const c = Math.cos(heading),
  s = Math.sin(heading);
export function arch(u: number, y: number, v: number): Vec3 {
  return [4610 + c * u + s * v, y, 5020 - s * u + c * v];
}

// Centres, summit elevations and footprint radii in metres. Broad shoulders
// below the talus keep the exposed spires connected to the surrounding rock.
type Stack = [x: number, z: number, top: number, rx: number, rz: number, yaw: number];
const shores: Stack[] = [
  [1130, 7820, 748, 103, 139, -0.26],
  [1784, 7840, 573, 49, 118, -0.25],
  [1798, 7620, 521, 49, 58, -0.35],
  [1395, 7550, 638, 116, 202, -0.48],
  [1295, 7230, 476, 74, 153, -0.33],
  [1160, 7130, 324, 176, 184, 0.65],
  [2490, 7610, 392, 77, 144, -0.36],
  [2596, 7510, 489, 49, 84, -0.36],
  [2536, 7392, 209, 62, 82, 0.32],
  [2810, 7370, 159, 58, 124, -0.67],
  [1250, 6162, 123, 312, 94, 0.04],
  [1455, 6100, 348, 83, 122, -0.37],
  [1644, 6092, 257, 26, 56, -0.34],
  [1845, 6039, 48, 138, 69, -0.31],
  [3620, 6450, 108, 210, 92, -0.41],
  [3346, 6328, 71, 66, 42, -0.47],
  [3770, 6511, 268, 36, 52, -0.37],
  [3853, 6520, 57, 68, 63, -0.32],
  [1994, 3740, 226, 306, 178, -0.47],
  [1828, 3559, 332, 84, 134, -0.4],
  [2070, 3820, 439, 58, 79, -0.47],
  [2270, 4020, 150, 140, 99, -0.33],
  [3224, 2160, 147, 186, 217, 0.41],
  [3062, 2070, 279, 75, 130, 0.41],
  [3321, 2410, 196, 54, 85, 0.48],
  [3343, 2595, 83, 112, 91, 0.42],
  [5865, 1022, 368, 182, 110, 0.21],
  [6323, 896, 671, 130, 147, 0.16],
  [6140, 904, 520, 91, 107, 0.18],
  [5550, 1097, 132, 244, 116, 0.35],
  [5400, 1142, 235, 52, 86, 0.35],
];
const stacks: Stack[] = [...shores];
for (const [x, z, y, w, d] of [
  [-405, 19, 54, 76, 69],
  [-319, -24, 176, 74, 80],
  [-237, 7, 321, 93, 85],
  [-172, 13, 269, 52, 64],
  [-247, 88, 126, 55, 46],
  [-309, 95, 66, 72, 45],
  [187, 0, 360, 83, 102],
  [272, -14, 462, 57, 78],
  [217, 97, 178, 52, 67],
  [305, 38, 269, 67, 73],
  [346, 49, 112, 96, 98],
  [383, 60, 163, 35, 49],
  [506, 52, 56, 92, 64],
]) {
  const [a, , b] = arch(x, 0, z);
  stacks.push([a, b, y, w, d, heading]);
}

// A submerged talus shelf bends the breakers around the fins. Limit the
// search to the current water column and keep dry land and open channels.
export function shoals(heightAt: HeightAt): HeightAt {
  const banks = stacks.map(([x, z, , w, d, yaw]) => ({
    x,
    z,
    w,
    d,
    cos: Math.cos(yaw),
    sin: Math.sin(yaw),
    reach: Math.max(w, d) * 1.83 + 59,
  }));
  let column = NaN;
  let near: typeof banks = [];
  return (x, z) => {
    let h = heightAt(x, z);
    if (h >= 0) return h;
    if (column !== x) {
      column = x;
      near = banks.filter((b) => Math.abs(x - b.x) < b.reach);
    }
    for (const b of near) {
      if (Math.abs(z - b.z) >= b.reach) continue;
      const u = (b.cos * (x - b.x) - b.sin * (z - b.z)) / b.w;
      const v = (b.sin * (x - b.x) + b.cos * (z - b.z)) / b.d;
      const r = Math.hypot(u, v);
      const slope = Math.max(0, (r - 1.03) * Math.min(b.w, b.d));
      const edge = 0.18 + 0.014 * slope + 0.00163 * slope * slope;
      const fade = smoothRise((r - 1.33) / (0.5 + 59 / Math.max(b.w, b.d)));
      if (h < -edge) h += (1 - fade) * (-edge - h);
    }
    return h;
  };
}

function smoothRise(x: number) {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
}

// The flared base can reach 1.46 radii. Cover its rotated perimeter in
// terrain-cell steps, including the corners on steep slopes.
function foot(height: HeightAt, x: number, z: number, w: number, d: number, yaw: number) {
  const base = height(x, z);
  if (base <= 0) return base - 19;
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  let bottom = base;
  function sample(u: number, v: number) {
    bottom = Math.min(bottom, height(x + c * u + s * v, z + c * v - s * u));
  }
  for (const side of [-1, 1]) {
    for (let a = -w * 1.46; a <= w * 1.46; a += 8) sample(a, side * d * 1.46);
    for (let b = -d * 1.46; b <= d * 1.46; b += 8) sample(side * w * 1.46, b);
  }
  return bottom - 15;
}

function inChannel(x: number, z: number, radius: number) {
  const across = c * (x - 4610) - s * (z - 5020);
  const along = s * (x - 4610) + c * (z - 5020);
  return Math.abs(across) < 65 + radius * 1.6 && Math.abs(along) < 330 + radius;
}

function outliers(heightAt: HeightAt) {
  const random = randomStream(0x43617370);
  const result: Stack[] = [];
  for (const [x, z, y, w, d, yaw] of stacks) {
    const bed = Math.max(0, heightAt(x, z));
    for (let j = 0; j < 7; j++) {
      const angle = random() * Math.PI * 2;
      const radius = j < 3 ? 0.82 : 1.21;
      const u = Math.cos(angle) * w * radius,
        v = Math.sin(angle) * d * radius;
      const a = x + Math.cos(yaw) * u + Math.sin(yaw) * v;
      const b = z + Math.cos(yaw) * v - Math.sin(yaw) * u;
      const top = bed + (y - bed) * (j < 3 ? 0.25 + random() * 0.39 : 0.037 + random() * 0.16);
      if (top < heightAt(a, b) + 3) continue;
      const scale = 0.12 + 0.28 * random();
      const turn = yaw + 0.51 * (random() - 0.5);
      if (!inChannel(a, b, Math.max(w, d) * scale))
        result.push([a, b, top, w * scale, d * scale, turn]);
    }
  }
  return result;
}

function tideLine(heightAt: HeightAt) {
  const pieces = [];
  const random = randomStream(0x11073);
  for (const [cx, cz, , w, d, yaw] of stacks) {
    if (heightAt(cx, cz) > 3) continue;
    for (let i = 0; i < 6; i++) {
      const a = random() * Math.PI * 2;
      const reach = 1.08 + random() * 0.44;
      const span = Math.min(28, Math.min(w, d) * (0.18 + random() * 0.23));
      for (let j = 0; j < 5; j++) {
        const scale = span * (1 - 0.19 * j) * (0.53 + 0.56 * random());
        const u = Math.cos(a) * w * reach + span * (random() - 0.5) * 2;
        const v = Math.sin(a) * d * reach + span * (random() - 0.5) * 2;
        const x = cx + Math.cos(yaw) * u + Math.sin(yaw) * v;
        const z = cz + Math.cos(yaw) * v - Math.sin(yaw) * u;
        if (inChannel(x, z, scale)) continue;
        if (heightAt(x, z) > 0 || scale < 1.5) continue;
        pieces.push({
          x,
          z,
          low: -scale * 0.28,
          w: scale,
          d: scale * (0.34 + 0.52 * random()),
          h: scale * (0.47 + 0.54 * random()),
          yaw: yaw + random() * 1.4,
          shape: 4,
        });
      }
    }
  }
  return pieces;
}

function sites(heightAt: HeightAt) {
  const towers = [...stacks, ...outliers(heightAt)].map(([x, z, top, w, d, yaw], i) => {
    const low = foot(heightAt, x, z, w, d, yaw);
    return { x, z, low, w, d, h: top - low, yaw, shape: i < stacks.length ? i % 3 : 3 };
  });
  return towers.concat(tideLine(heightAt));
}

export function formations(heightAt: HeightAt) {
  const rows = sites(heightAt);
  const fins = [1, 3.15, 5.38, 9.1, 0].map((seed, i) => ({
    mesh: i === 4 ? shale() : fin(seed, i === 3),
    instances: rows
      .filter((r) => r.shape === i)
      .map(({ x, z, low, w, h, d, yaw }) => ({
        model: transform([x, low, z], [0, yaw, 0], [w, h, d]),
      })),
  }));
  return [
    ...fins,
    { mesh: archStone(), instances: [{ model: transform(arch(0, 0, 0), [0, heading, 0]) }] },
  ];
}

export function sandstoneHulls(heightAt: HeightAt) {
  const hulls: Collider[] = [];
  for (const { x, z, low, w, h, d, yaw, shape } of sites(heightAt)) {
    if (shape >= 3) {
      hulls.push({ center: [x, low + h * 0.5, z], size: [1.38 * w, h, 1.38 * d], yaw });
      continue;
    }
    for (const [a, b, r] of [
      [0, 0.26, 1.07],
      [0.26, 0.71, 0.78],
      [0.71, 1, 0.62],
    ]) {
      hulls.push({
        center: [x, low + h * (a + b) * 0.5, z],
        size: [w * r * 2, h * (b - a), d * r * 2],
        yaw,
      });
    }
  }
  for (let u = -209; u < 220; u += 22) {
    const { low, high, depth } = bridgeLimits(u);
    hulls.push({
      center: arch(u, (low + high) * 0.5, -9 * Math.sin(4 * (u / 440 + 0.5))),
      size: [22, high - low, depth * 1.83],
      yaw: heading,
    });
  }
  return hulls;
}
