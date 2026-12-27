import { merge, surface, transform, transformPoint, type Vec3 } from "@crystal/geometry";
import type { HeightAt } from "../flight/terrain.ts";

export interface Jet {
  x: number;
  height: number;
  lip: number;
  pool: number;
  width: number;
  skew: number;
}
export interface Site {
  id: string;
  x: number;
  z: number;
  bank: number;
}
export interface Cliff extends Site {
  jets: readonly Jet[];
}

export const cliffs: readonly Cliff[] = [
  {
    id: "palisade",
    x: -10816,
    z: 7904,
    bank: 1.41,
    jets: [
      { x: -19.8, height: 326.4, lip: 74, pool: -7.3, width: 4.2, skew: -2.8 },
      { x: -8, height: 328.2, lip: 76, pool: -10.9, width: 12.4, skew: 0.9 },
      { x: 1.4, height: 327.95, lip: 74, pool: -6.9, width: 6.6, skew: 1.1 },
      { x: 16.6, height: 326.36, lip: 72, pool: -7.6, width: 2.96, skew: 3.4 },
    ],
  },
  {
    id: "fork",
    x: -6424,
    z: 5240,
    bank: -0.66,
    jets: [
      { x: -23, height: 169, lip: 38, pool: -11, width: 3.84, skew: -1 },
      { x: -12.42, height: 161, lip: 34, pool: -8, width: 8.22, skew: 1.4 },
      { x: -4.45, height: 162.5, lip: 33, pool: -7.2, width: 5.72, skew: 0.7 },
    ],
  },
];

export function sitePose({ x, z, bank }: Site) {
  return transform([x, 0, z], [0, Math.PI * 0.5 - bank, 0]);
}

export function jetTime(jet: Jet) {
  return Math.sqrt((2 * jet.height) / 9.81);
}

// Parameter v represents elapsed flight time. Equal steps in v stretch
// downstream as each strand accelerates towards the plunge pool.
export function point(jet: Jet, u: number, v: number): Vec3 {
  const w = (u - 0.5) * jet.width;
  const fold = Math.sin(w * 2.12 + jet.x) + 0.71 * Math.cos(w * 3.4 + v * 0.59);
  const eddy = Math.cos(w * 1.23 + jet.x * 0.43 - v * 2.36);
  const spray = v * (2.18 + 0.29 * Math.cos(v * 8.3 + jet.x));
  const splay = 1.35 - 0.17 * Math.sin(v * Math.PI) + 1.55 * v ** 1.62;
  return [
    jet.x + w * splay + jet.skew * v + 0.34 * v * Math.sin(jet.x + v * 18),
    jet.height * (1 - v * v),
    jet.lip + (jet.pool - jet.lip) * v + 0.61 * fold + spray * (eddy + 0.21 * fold),
  ];
}

export function openCliffs(heightAt: HeightAt) {
  return cliffs.filter((site) => {
    const model = sitePose(site);
    return site.jets.every((jet) => {
      const [x, y, z] = transformPoint(model, point(jet, 0.5, 0));
      const [a, , b] = transformPoint(model, point(jet, 0.5, 1));
      return Math.abs(heightAt(x, z) - y) < 18 && heightAt(a, b) < -2;
    });
  });
}

export function headwater(jet: Jet, u: number, t: number): Vec3 {
  const [x, y, z] = point(jet, u, 0);
  const lateral = (jet.x - x) * 0.31 * t + 0.96 * Math.sin(t * 5.1 + jet.x) * t;
  return [x + lateral, y + 1.38 * t * t + 0.34 * t, z + 17 * t];
}

export function flights(site: Cliff) {
  return merge(
    site.jets.map((jet, i) => {
      const v = (fraction: number) => Math.round(fraction * 54) - 10;
      const mesh = surface(
        Math.ceil(jet.width * 3.15),
        54,
        (u, fraction) => {
          const row = v(fraction);
          return row < 0 ? headwater(jet, u, -row / 10) : point(jet, u, row / 44);
        },
        [jet.width / 24, jetTime(jet) / 12, 0.08 + 0.21 * i],
      );
      const data = mesh.vertices;
      for (let j = 7; j < data.length; j += 12) {
        const row = v(data[j]);
        data[j] = row >= 0 ? row / 44 : ((row / 10) * 17) / (jet.lip - jet.pool);
      }
      return { mesh };
    }),
  );
}
