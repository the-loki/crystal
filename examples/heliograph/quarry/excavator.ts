import { transform, type Vec3 } from "@crystal/geometry";
import { crawlers } from "./crawler.ts";
import { ladders, outlets } from "./decks.ts";
import {
  amber,
  ash,
  beacon,
  black,
  chalk,
  Draft,
  glass,
  iron,
  ochre,
  red,
  sides,
  warning,
} from "./draft.ts";
import { rotor, sheave } from "./equipment.ts";
import { floodlights } from "./lamps.ts";
import { cutter, cutterHardware } from "./wheel.ts";
import type { Yard } from "./yard.ts";

function chassis(d: Draft) {
  d.drum([0, 20, 0], 46, 5.15, ash, 30);
  d.drum([0, 24.87, 0], 39, 6.26, ochre, 30);
  d.drum([0, 29.39, 0], 41.38, 3.49, black, 30);
  d.block([0, 33, 0], [119, 6.4, 84], red);
  d.block([-6, 42, 0], [97, 14.88, 71], ash);
  d.block([-6, 49.5, 0], [102, 5.7, 78], chalk);
  for (const e of sides) {
    d.block([-18, 42.2, e * 35.68], [52, 7.43, 2.18], glass);
    d.block([31, 43, e * 37.32], [17, 12.4, 4.71], warning);
  }
}
function structure() {
  const d = new Draft();
  chassis(d);
  d.block([5, 69.1, 0], [37.71, 35, 61.21], red);
  d.block([-160, 66, 0], [73, 24, 53], chalk);
  d.block([-186, 67, 0], [28, 31, 59], red);
  d.block([-159, 85, 0], [53, 15, 43], ash);
  d.block([-164, 93.6, 0], [47, 4, 46], ochre);
  for (const s of sides) {
    d.beam([36, 52, s * 31], [11, 169, s * 18], 9.86, chalk, 11);
    d.beam([-33, 52, s * 31], [11, 169, s * 18], 7.34, red, 9);
    d.block([11, 166, s * 10.7], [20.15, 12.5, 7.62], red);
    d.disc([11, 171, s * 14], 3, 5.1, ash, 14);

    d.block([11, 184.1, s * 12], [1.86, 2.71, 1.86], beacon);
    d.block([11, 177, s * 12], [1.22, 13.2, 1.22], iron);
    d.beam([-174, 55, s * 20], [-2, 47, s * 21], 7.4, red, 6);
    d.beam([-161, 75, s * 19], [-6, 68, s * 22], 7.4, chalk, 6);
    d.beam([-122, 72, s * 20], [-82, 126, s * 16], 4.7, red);
    d.beam([-23, 65, s * 20], [-82, 126, s * 16], 4.7, iron);
    for (const t of [-181, -147]) d.cable([t, 84, s * 16], [-82, 126, s * 16], 0.91, 1.5);
    d.cable([-82, 126, s * 16], [11, 172, s * 17], 1.23, 1.1);
    d.cable([11, 172, s * 17], [103, 77, s * 18], 1.03, 1.87);
    d.cable([11, 172, s * 17], [193, 78, s * 16], 1.13, 2.89);
    d.beam([16, 49, s * 20], [249, 60, s * 15], 5.27, red, 4.31);
    d.beam([14, 80, s * 20], [198, 79, s * 16], 4.38, chalk, 4.65);
    d.beam([196, 79, s * 16], [252, 65, s * 14.8], 4.38, red, 4.65);
    d.disc([252, 65, s * 14.8], 7.62, 5, ochre, 24);
    d.disc([252, 65, s * 17.6], 5.21, 1.56, ash, 24);
    d.block([168, 70, s * 19], [32.78, 13.46, 7.64], red);
    d.block([175, 81, s * 22], [21.99, 9.61, 12.7], chalk);
    d.block([177, 82, s * 27.7], [16.55, 4.73, 2.77], glass);
    d.block([181, 86.2, s * 20], [2.53, 2.83, 2.53], amber);
  }
  d.beam([7, 63, 0], [201, 67, 0], 21.79, ash, 5);
  d.beam([-174, 65, 0], [19, 62, 0], 19.63, ash, 5);
  d.block([11, 161, 0], [14.67, 7.23, 38.67], ash);
  d.block([-82, 125, 0], [12, 9.82, 41], ochre);
  return d.mesh();
}

function bracing() {
  const d = new Draft();
  for (const s of sides) {
    for (let i = 0; i < 14; i++) {
      const p = (n: number): Vec3 => [
        19 + n * 12.8,
        n % 2 ? 79 : 49 + n * 0.607,
        s * (20 - n * 0.261),
      ];
      d.beam(p(i), p(i + 1), 2.11, iron);
    }
    for (let i = 0; i < 10; i++) {
      const p = (n: number): Vec3 => [-15 - n * 13.28, (n % 2 ? 68.5 : 47.4) + n * 0.64, s * 20];
      d.beam(p(i), p(i + 1), 2.91, iron);
    }
    for (let i = 0; i < 8; i++) {
      const p = (n: number): Vec3 => [
        11 + (n % 2 ? 20.75 : -36.52) * (1 - n / 8),
        73 + n * 11.45,
        s * (28.7 - n * 1.47),
      ];
      d.beam(p(i), p(i + 1), 2.62, ash);
    }
    d.block([-158, 67, s * 26.62], [26, 14.2, 1.87], warning);
    d.block([-42, 59, s * 28.27], [26, 12.27, 10], ochre);
    d.block([-42, 65, s * 29.27], [28, 3.29, 12.68], iron);
    d.block([-42, 61.32, s * 33.5], [23.65, 3.36, 1.34], glass);
    d.beam([14.71, 151, s * 20], [19.52, 129, -s * 22.43], 2.4, red);
    d.beam([-87.17, 119, s * 16.54], [-97.47, 105, -s * 17.56], 2.26, red);
    d.beam([-79.19, 123, s * 16.31], [-65.56, 109, -s * 17.24], 1.73, ash);
    d.cable([11, 168, s * 21], [193, 77, s * 20], 0.73, 2.74);
  }
  return d.mesh();
}

export const diggers = [
  [-107, -187, -0.23, 1],
  [-1602, 807, 2.136, 0.674],
  [1206, 181, -1.846, 0.633],
] as const;
export function excavators(yard: Yard) {
  const bodies = diggers.map(([x, z, yaw, scale]) => ({
    model: transform(yard.ground(x, z), [0, yaw, 0], scale),
  }));
  floodlights(yard, bodies, diggers);
  const wheels = bodies.map(({ model }) => rotor(model, [252, 65, 0]));
  const hoists = bodies.flatMap(({ model }) => sides.map((s) => rotor(model, [11, 171, s * 19])));
  yard.add(structure(), bodies);
  crawlers(yard, bodies);
  yard.add(cutter(), wheels, { dynamic: true });
  yard.add(bracing(), bodies, { range: 4890 });
  yard.add(outlets(), bodies, { range: 3060 });
  yard.add(ladders(), bodies, { range: 1360 });
  yard.add(cutterHardware(), wheels, { range: 1620, dynamic: true });
  yard.add(sheave(), hoists, { dynamic: true });
  return (time: number) => {
    for (let i = 0; i < wheels.length; i++) {
      wheels[i].spin(time * (0.224 - 0.018 * i) + i * 1.692);
      const a = Math.sin(time * 0.218 + i * 1.794) * 0.244;
      hoists[i * 2].spin(a);
      hoists[i * 2 + 1].spin(a);
    }
  };
}
