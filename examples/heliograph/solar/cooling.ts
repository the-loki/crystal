import { lathe, surface, transform, type Vec3 } from "@crystal/geometry";
import {
  amber,
  ceramic,
  coal,
  concrete,
  Frame,
  iron,
  ivory,
  orange,
  origin,
  type Site,
  steel,
  tau,
  type Update,
} from "./frame.ts";

export const towers = [
  [-491, 73, 1.19],
  [-469, 218, 0.83],
  [-351, 306, 0.58],
  [194, -361, 1.32],
  [342, -395, 1.1],
  [111, -533, 0.67],
] as const;

export const fanHeight = 98;
const pedestal = ([x, z, scale]: readonly number[], y: number): Vec3 => [
  origin[0] + x,
  180 + y * scale,
  origin[2] + z,
];

function heatExchanger() {
  const f = new Frame();
  f.drum([0, 2, 0], 56, 5, concrete, 54, 36);
  f.drum([0, 13, 0], 44, 19, iron, 40, 36);
  f.drum([0, 23, 0], 50, 6, steel, 49, 48);
  f.add(
    lathe(
      [
        [48, 24],
        [43, 33],
        [37, 47],
        [33, 62],
        [31, 77],
        [31, 86],
        [34, 99],
        [35, 106],
        [34, 107],
        [31, 107],
        [29, 91],
        [28, 79],
        [32, 55],
        [42, 26],
      ],
      56,
      [0.603, 0.591, 0.563, 0.1],
    ),
  );
  f.add(
    lathe(
      [
        [32, 95],
        [34, 95],
        [35, 100],
        [33, 100],
      ],
      56,
      orange,
    ),
  );
  f.add(
    lathe(
      [
        [31, 102],
        [36, 102],
        [36, 105],
        [31, 105],
      ],
      56,
      iron,
    ),
  );
  f.drum([0, 66, 0], 30, 2, coal, 30, 48);
  f.drum([0, 81, 0], 7, 31, iron, 6, 12);
  for (let j = 0; j < 24; j++) {
    const a = (tau * j) / 24;
    const p = (r: number, y: number, b = a): Vec3 => [r * Math.sin(b), y, r * Math.cos(b)];
    f.beam(p(51, 4), p(46, 23, a + 0.23), 2.41, 2.66, ivory);
    f.beam(p(51, 4, a + 0.23), p(46, 23), 2.13, 2.17, ceramic);
    f.block(p(34.6, 104), [3.8, 5.3, 3.54], j % 6 ? steel : orange, 0, [0, a, 0]);
    if (j % 6 === 0) {
      f.pipe(
        [p(51, 3), p(52, 24), p(43, 34), p(37, 47), p(33, 62), p(31, 77), p(31, 86), p(35, 101)],
        1.71,
        steel,
      );
      f.drum(p(34.6, 107), 1.37, 1.57, amber, 1.21, 6);
    }
  }
  return f.finish();
}
function blower() {
  const f = new Frame();
  f.drum([0, 0, 0], 7.8, 8, steel, 6.33, 18);
  f.drum([0, 4, 0], 6.76, 1.71, orange, 6.01, 14);
  f.drum([0, 5, 0], 3, 1.82, iron, 2.37, 12);
  const vane = surface(
    8,
    3,
    (u, v) => {
      const r = 5.1 + u * 23.4;
      const a = u * u * 0.183 + (v - 0.5) * (0.641 - 0.433 * u);
      return [r * Math.sin(a), (0.5 - v) * (3.57 - 1.1 * u), r * Math.cos(a)];
    },
    (u) => (u > 0.87 ? orange : ivory),
  );
  for (let j = 0; j < 9; j++) f.add(vane, [0, 0, 0], [0, (j * tau) / 9, 0]);
  return f.finish();
}

function conduits(site: Site) {
  const f = new Frame();
  for (let i = 0; i < 3; i++) {
    const x = -517 + 8.5 * i,
      y = 11 + 6 * i;
    const paint = i === 1 ? orange : steel;
    f.pipe(
      [
        [x, 11, -117],
        [x, y + 3, -79],
        [x, y, 42],
      ],
      3.21,
      paint,
      8,
    );
    f.pipe(
      [
        [-466 + 6 * i, y, 92],
        [-458 + 6 * i, y, 168],
        [-469 + 6 * i, 12, 210],
      ],
      2.68,
      paint,
      8,
    );
    f.pipe(
      [
        [212, 9 + 5 * i, -364],
        [249, y, -383],
        [334, 12 + 4 * i, -386],
      ],
      3.26,
      paint,
      8,
    );
    f.pipe(
      [
        [184 - 7 * i, y, -371],
        [153 - 7 * i, y, -405],
        [113 - 7 * i, 9, -512],
      ],
      2.71,
      paint,
      8,
    );
  }
  for (let i = 0; i < 3; i++) {
    const z = -78 + i * 41;
    f.block([-509, 5, z], [31, 11, 5], concrete);
    f.block([-509, 9, z], [35, 6.45, 7.36], iron);
  }
  site.add(f.finish());
}

export function cooling(site: Site): Update {
  conduits(site);
  site.add(
    heatExchanger(),
    towers.map((t) => transform(pedestal(t, 0), [0, 0, 0], t[2])),
  );
  const fans = site.add(
    blower(),
    towers.map((t) => transform(pedestal(t, fanHeight))),
    1407,
  );
  let last = NaN;
  return (_, time, active, eclipse) => {
    const angle = time * 0.59 + active * 5.23 + eclipse * 0.97;
    if (last === angle) return;
    for (const [i, t] of towers.entries()) {
      const model = fans.instances[i].model;
      const phase = angle * (i % 2 ? -0.86 : 1.13) + i;
      model[0] = model[10] = Math.cos(phase) * t[2];
      model[2] = -Math.sin(phase) * t[2];
      model[8] = -model[2];
      model[5] = t[2];
    }
    last = angle;
    fans.revision++;
  };
}
