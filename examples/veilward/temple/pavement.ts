import { type Color, surface, type Vec3 } from "@crystal/geometry";
import {
  alloy,
  copper,
  dark,
  Mason,
  oldGold,
  patina,
  plate,
  radial,
  random,
  tau,
} from "./masonry.ts";

const timber: Color[] = [
  [0.212, 0.091, 0.039, 1],
  [0.141, 0.066, 0.038, 1],
  [0.247, 0.125, 0.059, 1],
  [0.094, 0.048, 0.031, 1],
];
export function deck(
  planks: Mason,
  iron: Mason,
  z: number,
  length: number,
  rng: ReturnType<typeof random>,
) {
  const row = new Mason();
  for (let i = 0; i < 4; i++) {
    const middle = (i - 1.5) * length * 0.25;
    const top = middle + length * 0.125 - 0.008;
    const bottom = middle - length * 0.125 + 0.008;
    const joint = (i % 2 ? 1 : -1) * rng(0.587, 1.73);
    for (const [l, r] of [
      [-3.938, joint - 0.012],
      [joint + 0.012, 3.938],
    ]) {
      const chip = rng(0.015, 0.092);
      plate(
        row,
        [
          [l, top - 0.039],
          [l + chip, top],
          [r - 0.043, top],
          [r, top - chip],
          [r, bottom + 0.025],
          [r - chip, bottom],
          [l + 0.03, bottom],
          [l, bottom + chip],
        ],
        rng(0.004, 0.007),
        0.043,
        timber[Math.floor(rng(0, timber.length))],
        [0.056, 0.033, 0.018, 1],
        0.012,
      );
      for (const x of [l + 0.145, r - 0.145]) {
        const pin = Math.abs(x) > 3.63 ? Math.sign(x) * 3.522 : x;
        iron.drum([pin, 0.006, z - middle], 0.046, 0.016, alloy, 0.034, 6);
      }
    }
  }
  planks.add(row.finish(), [0, 0, z], [-Math.PI / 2, 0, 0]);
}

// Progressive courses of slate surround the compass. A gap at each joint
// exposes the lower cobbles instead of stacking two faces in the same plane.
export function astrolabe(stone: Mason, metal: Mason, z: number) {
  const rng = random(4881);
  const center: Vec3 = [0, 0, z];
  for (const [r, w, n] of [
    [2.56, 1.6, 16],
    [4.31, 1.96, 24],
    [6.42, 1.286, 32],
    [7.826, 2.435, 40],
  ]) {
    const pitch = tau / n;
    for (let i = 0; i < n; i++) {
      const a = (i + (n % 16 ? 0.25 : 0)) * pitch;
      const gap = rng(0.014, 0.038);
      const h = rng(0.003, 0.007);
      const tint: Vec3 = i % 4 ? [0.172, 0.296, 0.351] : [0.781, 0.863, 0.826];
      stone.add(
        surface(
          6,
          1,
          (u, v) => radial(r + w * v, h, a + gap / r + (1 - u) * (pitch - (2 * gap) / r)),
          tint,
        ),
        center,
      );
      const ray = (radius: number): Vec3 => radial(radius, 0.009, a, z);
      metal.block(ray(r + 0.5 * w), [0.037, 0.004, w * 0.87], i % 4 ? patina : copper, 0, [
        0,
        a,
        0,
      ]);
      if (i % 4 === 0) {
        metal.block(ray(r + 0.17 * w), [0.167, 0.01, 0.167], oldGold, 0, [0, a + Math.PI / 4, 0]);
      }
    }
    metal.band([0, 0.0098, z], r - 0.12, 0.076, alloy, 144);
    metal.band([0, 0.009, z], r - 0.038, 0.021, oldGold, 144);
  }
  for (let i = 0; i < 16; i++) {
    const a = (tau * i) / 16;
    for (const side of [-1, 1]) {
      const p = (t: number): Vec3 =>
        radial(3.12 + t * 6.92, 0.013, a + side * 0.12 * Math.sin(t * Math.PI), z);
      metal.add(
        surface(
          18,
          1,
          (u, v) => {
            const [x, y, d] = p(u);
            const w = (v - 0.5) * (0.102 * Math.sin(u * Math.PI));
            return [x + w * Math.cos(a), y, d - w * Math.sin(a)];
          },
          i % 4 ? copper : oldGold,
          () => [0, 1, 0],
        ),
      );
    }
    metal.block(radial(10.271, 0.009, a, z), [0.141, 0.006, 0.363], dark, 0, [0, a, 0]);
    metal.block(radial(10.271, 0.014, a, z), [0.07, 0.004, 0.22], oldGold, 0, [0, a, 0]);
  }
}
