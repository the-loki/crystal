import { lathe, multiply, surface, transform } from "@crystal/geometry";
import type { Instance } from "@crystal/renderer";
import { sign } from "../quarry/sign.ts";
import {
  chalk,
  Frame,
  ice,
  ink,
  iron,
  oxblood,
  saffron,
  sides,
  steel,
  wine,
  zinc,
} from "./paint.ts";
import { period } from "./traffic.ts";
import type { Yard } from "./yard.ts";

function rotor() {
  const f = new Frame();
  for (let j = 0; j < 11; j++) {
    f.add(
      surface(
        5,
        2,
        (u, v) => {
          const r = 0.276 + u * 1.256;
          const a = (j * Math.PI * 2) / 11 - 0.543 * u * u - v * (0.479 - 0.188 * u);
          return [
            r * Math.cos(a),
            0.043 * Math.sin(v * Math.PI) - 0.071 * (v - 0.5),
            r * Math.sin(a),
          ];
        },
        iron,
      ),
    );
  }
  f.drum([0, 0.039, 0], 0.37, 0.18, zinc, 0.304, 20);
  f.drum([0, 0.125, 0], 0.273, 0.051, wine, 0.216, 8);
  f.drum([0, 0.146, 0], 0.111, 0.064, steel, 0.111, 8);
  return f.finish();
}

function housing() {
  const f = new Frame();
  f.block([0, -0.186, 0], [4.148, 0.242, 4.612], iron, 0.117);
  f.drum([0, -0.096, 0], 1.805, 0.067, steel, 1.805, 36);
  f.add(
    lathe(
      [
        [1.894, -0.092],
        [1.842, 0.083],
        [1.682, 0.12],
        [1.596, 0.046],
        [1.558, -0.059],
      ],
      40,
      zinc,
    ),
  );
  f.add(
    lathe(
      [
        [1.736, 0.109],
        [1.731, 0.137],
        [1.671, 0.136],
        [1.668, 0.107],
      ],
      40,
      oxblood,
    ),
  );
  for (const s of sides) {
    f.block([s * 1.936, -0.04, 0], [0.128, 0.124, 3.875], ink);
    for (const t of sides) {
      f.drum([s * 1.642, -0.051, t * 1.653], 0.168, 0.112, steel, 0.168, 12);
      f.drum([s * 1.642, 0.002, t * 1.653], 0.104, 0.065, zinc, 0.104, 6);
      f.block([s * 1.63, -0.026, t * 2.062], [0.476, 0.081, 0.159], saffron);
    }
  }
  return f.finish();
}

function hood() {
  const f = new Frame();
  f.hull(
    [
      [8.833, 0, 0.119, 2.539, 2.923],
      [9.273, 0, 0.261, 2.07, 2.051],
    ],
    steel,
  );
  for (let i = 0; i < 10; i++)
    f.block([0, 9.269, 0.297 + (i - 4.5) * 0.357], [3.633, 0.099, 0.199], zinc, 0, [0.463, 0, 0]);
  f.block([0, 9.144, 4.487], [3.95, 0.178, 3.494], wine, 0.062);
  f.block([0, 9.222, 4.388], [3.67, 0.183, 2.956], chalk, 0.073);
  f.add(sign("25", 1.728, ink), [0, 9.333, 4.451], [-Math.PI / 2, 0, 0]);
  f.block([0, 9.09, -13.776], [4.11, 0.326, 1.176], steel, 0.138);
  for (const s of sides) {
    f.block([s * 1.649, 9.238, -13.74], [0.398, 0.071, 0.864], ice);
    f.pipe(
      [
        [s * 2.053, 8.924, -13.814],
        [s * 2.27, 9.393, -13.176],
        [s * 2.27, 9.393, 1.502],
        [s * 2.177, 8.791, 2.436],
      ],
      0.129,
      ink,
    );
    for (let j = 0; j < 6; j++) {
      f.block([s * 2.241, 9.265, -12.733 + j * 2.504], [0.427, 0.553, 0.191], wine, 0.076);
    }
    f.pipe(
      [
        [s * 1.55, 9.038, 6.733],
        [s * 1.61, 9.321, 6.024],
        [s * 1.61, 9.321, 2.632],
        [s * 1.55, 9.038, 2.068],
      ],
      0.061,
      zinc,
    );
  }
  return f.finish();
}

function battery() {
  const f = new Frame();
  f.hull(
    [
      [7.833, 0, 0, 2.892, 4.81],
      [8.553, 0, 0, 2.457, 4.115],
    ],
    oxblood,
    0.197,
  );
  f.block([0, 8.547, 0], [1.541, 0.32, 7.74], ink, 0.134);
  for (let j = 0; j < 10; j++) f.block([0, 8.728, (j - 4.5) * 0.67], [1.28, 0.082, 0.291], iron);
  for (const s of sides) {
    f.block([s * 1.625, 8.567, 0], [1.221, 0.161, 7.947], steel);
    for (const x of [1.35, 1.816]) {
      f.pipe(
        [
          [x * s, 8.33, -4.23],
          [x * s, 8.74, -3.67],
          [x * s, 8.74, 3.67],
          [x * s, 8.33, 4.23],
        ],
        0.183,
        saffron,
        8,
      );
    }
    for (const t of sides) {
      f.block([0, 8.376, t * 13.268], [3.825, 0.44, 1.712], ink, 0.125);
      for (let j = 0; j < 8; j++)
        f.block([(j - 3.5) * 0.454, 8.582, t * 13.268], [0.277, 0.173, 1.27], iron);
      for (const z of [2.776, 1.137])
        f.block([1.599 * s, 8.712, t * z], [1.137, 0.452, 0.273], iron);
      f.block([1.936 * s, 8.523, t * 10.976], [0.468, 0.204, 1.362], chalk);
    }
  }
  return f.finish();
}

export function cooling(yard: Yard, ends: Instance[], motors: Instance[]) {
  const mounts = [...ends, ...motors].flatMap((car, i) =>
    sides.map((s) => ({
      car,
      mount: transform([
        0,
        i < ends.length ? 9.353 : 8.731,
        i < ends.length ? -8.109 + s * 2.543 : s * 7.737,
      ]),
      casing: { model: transform() },
      rotor: { model: transform() },
    })),
  );
  const close = { moving: true, shadow: false };
  yard.add(
    rotor(),
    mounts.map((m) => m.rotor),
    { ...close, kind: 2221, range: 548 },
  );
  yard.add(
    housing(),
    mounts.map((m) => m.casing),
    { ...close, kind: 2222, range: 947 },
  );
  yard.add(hood(), ends, { ...close, kind: 2223, range: 947 });
  yard.add(battery(), motors, { ...close, kind: 2223, range: 947 });
  return (time: number, head: number) => {
    const angle = 2 * Math.PI * 127 * ((time % period) / period) + head * 0.0123;
    const rotations = sides.map((s) => transform([0, 0, 0], [0, s * angle, 0]));
    for (const [i, m] of mounts.entries()) {
      m.casing.model.set(multiply(m.car.model, m.mount));
      m.rotor.model.set(multiply(m.casing.model, rotations[i % 2]));
    }
  };
}
