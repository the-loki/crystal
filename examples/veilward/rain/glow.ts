import type { Vec3 } from "@crystal/geometry";
import { curve, random } from "../temple/masonry.ts";
import { smooth } from "./drops.ts";
import type { Sheet } from "./sheet.ts";
import { cell, skyFlash } from "./storm.ts";

const channels: [Vec3, Vec3, Vec3][] = [
  [
    [32.45, 84.3, 114.3],
    [28.78, 58.31, 115],
    [23.273, 14.46, 103.214],
  ],
  [
    [-48.37, 91.52, 119.44],
    [-22.318, 55.682, 127.836],
    [-17.402, 27.666, 107.484],
  ],
  [
    [-41.994, 76.183, 81.796],
    [-35.427, 51.94, 93.126],
    [-47.692, 16.318, 88.39],
  ],
  [
    [11.691, 98.346, 134.154],
    [21.268, 78.623, 122.945],
    [6.941, 37.118, 113.531],
  ],
];

export function lightning(sheet: Sheet, time: number, amount: number) {
  const index = cell(time);
  if (index < 0) return;
  const intensity = skyFlash(time) * Math.sqrt(amount);
  if (intensity < 0.008) return;
  const [start, bend, end] = channels[index];
  const main = curve(start, bend, end);
  const rng = random(696842 + index * 10721);
  function stroke(a: Vec3, b: Vec3, glow: number, r: number) {
    const x = b[0] - a[0],
      y = b[1] - a[1],
      z = b[2] - a[2];
    const d = 1 / (Math.hypot(x, y) || 1);
    sheet.quad(
      7,
      a[0] + x * 0.5,
      a[1] + y * 0.5,
      a[2] + z * 0.5,
      -y * r * d,
      x * r * d,
      0,
      x * 0.55,
      y * 0.55,
      z * 0.55,
      glow,
      0,
      r,
    );
    sheet.stats.bolts++;
  }
  function split(a: Vec3, b: Vec3, depth: number, gain: number, r: number) {
    if (depth === 0) {
      stroke(a, b, gain, r);
      return;
    }
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const mid: Vec3 = [
      (a[0] + b[0]) * 0.5 + len * rng(-0.264, 0.264),
      (a[1] + b[1]) * 0.5 + len * rng(-0.092, 0.092),
      (a[2] + b[2]) * 0.5 + len * rng(-0.114, 0.114),
    ];
    split(a, mid, depth - 1, gain, r);
    split(mid, b, depth - 1, gain, r);
  }
  let tip = start;
  for (let j = 1; j <= 15; j++) {
    const [x, y, z] = main(j / 15);
    const next: Vec3 = [x + rng(-1.526, 1.577), y, z + rng(-1.321, 1.317)];
    split(tip, next, 3, intensity, 0.477 - j * 0.013);
    if (j % 2 === 0 && j <= 12) {
      const branch: Vec3 = [
        x + (j % 4 === 0 ? -1 : 1) * rng(6.1, 13.48),
        y - rng(6.1, 11.24),
        z + rng(-3.93, 3.19),
      ];
      split(next, branch, 4, intensity * rng(0.32, 0.57), 0.248);
    }
    tip = next;
  }
}

export function fireflies(sheet: Sheet, time: number, amount: number) {
  const [x, y, z] = sheet.eye;
  if (y < -5 || y > 13) return;
  const rng = random(357221);
  for (let i = 0; i < 115; i++) {
    const seed = rng();
    const height = rng(0.492, 2.519);
    const side = i % 2 === 0 ? -1 : 1;
    const a = time * (0.612 + 0.517 * seed) + i * 2.12;
    const pz = rng(-31, 72) + 0.703 * Math.sin(a * 0.921);
    const rx = Math.sqrt(Math.max(0, 256 - pz * pz, 400 - (pz - 54) ** 2));
    const px = side * (Math.max(rx, 5.951) - 0.71 + 0.651 * Math.sin(a));
    const py = height + 0.197 * Math.cos(a * 0.77 + seed);
    const depth = (px - x) * sheet.vx + (py - y) * sheet.vy + (pz - z) * sheet.vz;
    const d2 = (px - x) ** 2 + (py - y) ** 2 + (pz - z) ** 2;
    if (depth < 1.623 || d2 > 511 || depth * depth < d2 * 0.241) continue;
    const light =
      (0.56 + 0.411 * Math.sin(a * 1.296)) *
      smooth((depth - 1.623) * 0.474) *
      smooth((511 - d2) * 0.0042) *
      smooth(amount * 3.6);
    if (light < 0.029) continue;
    const radius = 0.052 + 0.119 * seed;
    sheet.quad(
      6,
      px,
      py,
      pz,
      radius * sheet.rx,
      0,
      radius * sheet.rz,
      0,
      radius,
      0,
      light,
      0,
      seed,
    );
    sheet.stats.flies++;
  }
}
