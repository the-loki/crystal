import { transform, type Vec2 } from "@crystal/geometry";
import { courts } from "./ground.ts";
import { mapStone, type Site } from "./kit.ts";
import {
  alloy,
  amber,
  chalk,
  copper,
  dark,
  diamond,
  Mason,
  oldGold,
  patina,
  plate,
  radial,
  random,
  rock,
  silt,
  tau,
} from "./masonry.ts";

import { astrolabe, deck } from "./pavement.ts";

function compass() {
  const f = new Mason();
  for (const [r, w, finish] of [
    [0.11, 0.19, alloy],
    [0.34, 0.041, oldGold],
    [0.497, 0.076, copper],
    [0.592, 0.021, amber],
    [2.094, 0.032, oldGold],
    [2.18, 0.092, dark],
    [2.287, 0.027, copper],
  ] as const)
    f.band([0, 0.009, 0], r, w, finish, 88);
  const arrow = new Mason();
  plate(
    arrow,
    [
      [0, 0.27],
      [0.219, 0.694],
      [0, 2.246],
      [-0.219, 0.694],
    ],
    0.013,
    0.018,
    alloy,
    oldGold,
    0.144,
  );
  plate(
    arrow,
    [
      [0, 0.514],
      [0.116, 0.751],
      [0, 1.943],
      [-0.116, 0.751],
    ],
    0.015,
    0.012,
    dark,
    patina,
  );
  diamond(arrow, [0, 0.773, 0.017], 0.069, 0.244, amber, oldGold);
  const needle = arrow.finish();
  for (let j = 0; j < 16; j++) {
    const t = (j * tau) / 16;
    const s = j % 2 === 0 ? 1 : 0.719;
    f.add(needle, [0, 0, 0], [-Math.PI / 2, t, 0], [s, s, 1]);
  }
  for (let j = 0; j < 56; j++) {
    const a = (j * tau) / 56;
    f.block(
      radial(2.253, 0.008, a),
      [0.024, 0.009, j % 4 ? 0.116 : 0.369],
      j % 4 ? copper : oldGold,
      0,
      [0, a, 0],
    );
  }
  return f.finish();
}

function paving(stone: Mason, z: number, depth: number, rng: ReturnType<typeof random>) {
  const row = new Mason();
  const count = Math.floor(rng(4, 8));
  const beat = 7.942 / count;
  const edge = () => rng(0.023, 0.078) * (rng() < 0.12 ? 2 : 1);
  const slab = (outline: Vec2[]) => {
    plate(
      row,
      outline,
      rng(0.003, 0.007),
      0.088,
      rng() < 0.106 ? silt : rock,
      silt,
      rng(0.012, 0.026),
    );
  };
  const cut = (at: number) => -3.971 + at * beat + (at === count ? 0 : rng(-0.208, 0.208) * beat);
  const u = depth * 0.5 - 0.008;
  let start = -3.971;
  for (let j = 0; j < count; j++) {
    const l = start + 0.01,
      r = cut(j + 1) - 0.009;
    start = r + 0.009;
    const top: Vec2[] = [
      [l, u - edge()],
      [l + edge(), u],
      [r - edge(), u],
      [r, u - edge()],
    ];
    const bottom: Vec2[] = [
      [r, -u + edge()],
      [r - edge(), -u],
      [l + edge(), -u],
      [l, -u + edge()],
    ];
    if (rng() < 0.29) {
      const a = rng(-0.45, 0.41),
        b = rng(-0.42, 0.45);
      const split: Vec2[] = [
        [r, a],
        [l * 0.317 + r * 0.683, a * 0.66 + b * 0.34 - 0.076],
        [l * 0.61 + r * 0.39, a * 0.372 + b * 0.628 + 0.082],
        [l, b],
      ];
      slab([...top, ...split]);
      slab([...bottom, ...split.reverse().map(([x, y]): Vec2 => [x, y - 0.022])]);
    } else {
      slab([...top, [r - 0.016, -u * 0.435], ...bottom, [l + 0.009, u * 0.311]]);
    }
  }
  stone.add(row.finish(), [0, 0, z], [-Math.PI / 2, 0, 0]);
}

export function engrave(site: Site) {
  const stone = new Mason(),
    f = new Mason();
  const rng = random(48908);
  const length = 1.538;
  const planks = new Mason();
  for (const [start, n] of [
    [-32, 14],
    [10.64, 20],
  ]) {
    for (let i = 0; i < n; i++) {
      const z = start + length * (i + 0.5);
      if (z > 16.4 && z < 33.1) deck(planks, f, z, length, rng);
      else paving(stone, z, length, rng);
    }
    for (const s of [-1, 1])
      for (const x of [3.96, 4.32]) {
        const z = start + n * length * 0.5;
        f.block([x * s, 0.001, z], [0.119, 0.016, n * length], dark);
        f.block([x * s, 0.011, z], [0.034, 0.005, n * length], x > 4 ? alloy : oldGold);
      }
    for (let i = 0; i < n; i++) {
      const z = start + length * (i + 0.5);
      for (const s of [-1, 1]) {
        f.block([s * 4.137, 0.006, z], [0.204, 0.012, 0.204], alloy, 0, [0, Math.PI / 4, 0]);
        f.block([s * 4.137, 0.013, z], [0.076, 0.006, 0.076], i % 4 === 0 ? amber : oldGold, 0, [
          0,
          Math.PI / 4,
          0,
        ]);
        for (let j = 0; j < 2; j++)
          f.block([s * 3.812, 0.007, z + 0.61 - j * 0.061], [0.341, 0.008, 0.029], copper);
      }
    }
  }
  for (const { r, z } of courts) {
    for (const [d, w, c] of [
      [0.53, 0.066, alloy],
      [0.548, 0.017, oldGold],
      [0.88, 0.147, copper],
      [0.912, 0.028, oldGold],
      [0.971, 0.096, patina],
    ] as const) {
      f.band([0, 0.009, z], r * d, w, c, 208);
    }
    for (let i = 0; i < 72; i++) {
      const a = (i * tau) / 72;
      const m = i % 3 === 0;
      f.block(
        radial(r * 0.902, 0.006, a, z),
        [m ? 0.173 : 0.055, 0.013, m ? 0.491 : 0.294],
        m ? alloy : oldGold,
        0,
        [0, a, 0],
      );
      if (m)
        f.block(radial(r * 0.902, 0.016, a, z), [0.063, 0.005, 0.23], i % 6 ? oldGold : amber, 0, [
          0,
          a,
          0,
        ]);
    }
    stone.drum([0, -0.22, z], 2.477, 0.456, chalk, 2.477, 96);
  }
  astrolabe(stone, f, courts[1].z);
  // The walkable slab already casts the footprint of all four shallow reliefs.
  site.add("timber", planks.finish()).castShadow = false;
  site.add("slate", mapStone(stone.finish(), 3.11)).castShadow = false;
  site.add("bronze", f.finish()).castShadow = false;
  const centers = courts.map(({ z }) => transform([0, 0, z]));
  site.add("bronze", compass(), centers).castShadow = false;
}
