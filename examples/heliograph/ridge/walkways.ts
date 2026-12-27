import { surface, transform, type Vec3 } from "@crystal/geometry";
import {
  amber,
  ceramic,
  coal,
  Frame,
  frost,
  glass,
  iron,
  ivory,
  steel,
  tau,
  windowpane,
} from "../solar/frame.ts";
import { base, bulb, type Mount, offset, platform, red, slate, yellow } from "./site.ts";

function entrance(f: Frame) {
  for (let step = 0; step < 9; step++) {
    f.block([38.33 + step * 0.466, 0.1 + 0.193 * step, 0], [0.48, 0.27, 17], steel);
    f.block([38.13 + step * 0.466, 0.234 + 0.193 * step, 0], [0.14, 0.057, 16.94], yellow);
  }
  f.block([51.14, 5.76, 0], [2.45, 7.9, 38], iron);
  f.block([49.44, 8.77, 0], [2.46, 1.16, 34.92], ceramic, 0.11);
  f.block([48.11, 8.26, 0], [0.38, 0.29, 31.61], frost);
  f.block([47.2, 8.22, 0], [4.98, 0.33, 13.7], slate, 0.09);
  f.block([44.76, 8.14, 0], [0.25, 0.36, 14.17], red);
  f.block([49.92, 5.22, 0], [0.28, 6.83, 12.16], slate);
  for (let i = 0; i < 17; i++) f.block([49.68, 2.03 + i * 0.33, 0], [0.23, 0.24, 11.94], steel);
  for (const s of [-1, 1]) {
    f.block([49.08, 5.32, s * 6.43], [2.12, 7.16, 1.01], red, 0.19);
    f.block([48.03, 4.55, s * 6.41], [0.21, 4.36, 0.24], amber);
    f.block([49.78, 4.09, s * 9.1], [0.73, 4.52, 3.83], ceramic, 0.2);
    f.block([49.35, 3.86, s * 9.1], [0.22, 3.86, 2.76], slate);
    f.block([49.21, 4.11, s * 9.1], [0.15, 1.55, 2.34], glass);
    f.block([49.25, 6.33, s * 9.11], [0.31, 0.37, 2.81], frost);
    f.block([49.48, 5.83, s * 14.31], [0.91, 3.17, 5.27], windowpane);
    for (let i = 0; i < 4; i++) {
      f.block([48.88, 5.81, s * (12.5 + i * 1.27)], [0.37, 3.86, 0.18], steel);
      f.drum([44.81, 2.68, s * (9.72 + i * 2.87)], 0.31, 1.84, red, 0.29, 12);
      f.drum([44.81, 3.21, s * (9.72 + i * 2.87)], 0.33, 0.43, yellow, 0.31, 12);
    }
    for (let i = 0; i < 6; i++) {
      const x = 38.52 + i * 1.88;
      f.pipe(
        [
          [x, i < 2 ? i * 0.77 : 1.73, s * 8.14],
          [x, i < 2 ? 1.55 + i * 0.77 : 3.08, s * 8.14],
        ],
        0.097,
        yellow,
      );
    }
    f.pipe(
      [
        [38.47, 1.55, s * 8.14],
        [42.38, 3.08, s * 8.14],
        [48.11, 3.08, s * 8.14],
      ],
      0.116,
      yellow,
    );
  }
}

function lines(f: Frame) {
  for (const s of [-1, 1]) {
    for (const y of [2.37, 3.21]) {
      const z = s * 32.18;
      f.pipe(
        [
          [46, y, s * 21.9],
          [56, y, z],
          [90, y, z],
          [98, y, s * 24],
        ],
        0.111,
        yellow,
      );
    }
    for (let i = 0; i < 11; i++)
      f.pipe(
        [
          [56 + i * 3.33, 1.31, s * 32.18],
          [56 + i * 3.33, 3.21, s * 32.18],
        ],
        0.084,
        ivory,
      );
    for (let j = 0; j < 9; j++) {
      const z = -32 - j * 4.39;
      f.beam(
        [62 + s * 3.11, 9.38, z],
        [62 + s * 3.17, j % 2 ? 13.53 : 13.19, z + 2],
        0.48,
        0.5,
        red,
      );
      if (s === 1) f.block([61.85, 13.74, z], [7.58, 0.39, 0.73], ceramic);
    }
    for (const z of [16, -16]) {
      if (s === 1)
        f.pipe(
          [
            [87, 22.33, z],
            [87, 23.45, z],
            [78, 23.45, z],
            [78, 24.5, z],
            [69, 24.5, z],
          ],
          0.62,
          iron,
        );
      f.pipe(
        [
          [86, 22.33, z - s * 1.86],
          [86, 23.36, z - s * 1.86],
          [70, 23.36, z - s * 1.86],
        ],
        0.47,
        steel,
      );
    }
    f.pipe(
      [
        [58, 4.17, s * 29.09],
        [74, 4.17, s * 29.09],
        [74, 8.63, s * 29.09],
        [96, 8.63, s * 29.09],
      ],
      0.45,
      steel,
    );
    for (const y of [-5.21, -4.22]) {
      f.pipe(
        [
          [-27, y, s * 33.91],
          [-18, y, s * 31.33],
          [32, y, s * 31.33],
          [49, y, s * 19.91],
        ],
        0.33,
        iron,
      );
    }
    for (let i = 0; i < 13; i++) {
      const x = -18 + 4 * i;
      f.block([x, -4.74, s * 31.33], [0.32, 2.68, 1.2], red);
      f.beam([x, -7.17, s * 15], [x, -2.72, s * 32.23], 1.27, 1.14, i % 3 ? steel : ceramic);
    }
  }
  f.block([62, 9.36, -50], [7.32, 0.77, 46], iron);
  f.block([62, 11.47, -50], [6.02, 4.02, 44], windowpane);
  f.block([62, 13.42, -50], [6.94, 0.62, 46], ivory);
  f.block([58.35, 9.56, -50], [0.26, 0.61, 42], amber);
  f.block([108, 7.86, 0], [28, 5.52, 9.98], slate);
  f.block([108, 10.94, 0], [28.48, 0.76, 10.5], ceramic);
  for (const z of [-5, 5]) f.block([108, 8.63, z], [27.98, 0.45, 0.4], frost);
}

function mast(f: Frame, x: number, z: number) {
  f.drum([x, 24.27, z], 2.16, 4.72, iron, 1.74, 18);
  for (let i = 0; i < 3; i++) {
    const a = (i * tau) / 3;
    f.beam([x + Math.cos(a) * 3.08, 22.21, z + Math.sin(a) * 3.08], [x, 32.41, z], 0.44, 0.38, red);
  }
  f.drum([x, 32, z], 0.54, 14.54, ivory, 0.33, 14);
  f.drum([x, 38.71, z], 0.79, 1.2, red, 0.74, 12);
  f.drum([x, 42.08, z], 0.16, 6.4, steel, 0.12, 12);
  f.drum([x, 45.46, z], 0.41, 0.78, bulb, 0.39, 12);
  for (const h of [29, 34]) f.block([x, h, z], [4.7, 0.34, 0.63], slate);
}

function rotor() {
  const f = new Frame();
  f.drum([0, 0, 0], 0.59, 1.27, steel, 0.52, 12);
  for (let i = 0; i < 3; i++) {
    const a = (tau * i) / 3,
      c = Math.cos(a),
      s = Math.sin(a);
    f.pipe(
      [
        [0, 0, 0],
        [3.33 * c, 0, 3.33 * s],
      ],
      0.147,
      iron,
    );
    const cup = surface(
      16,
      7,
      (u, v) => {
        const r = 1.13 * Math.sin(v * 1.57),
          x = 3.4 + r * Math.cos(u * tau),
          z = 1.13 * Math.cos(v * 1.57);
        return [c * x - s * z, r * Math.sin(u * tau), s * x + c * z];
      },
      i ? ivory : red,
    );
    f.add(cup);
    f.drum([3.41 * c, 0, 3.41 * s], 1.04, 0.26, coal, 1.04, 16, [Math.PI / 2, -a, 0]);
  }
  return f;
}

export function walkways(add: Mount) {
  const housing = new Frame();
  entrance(housing);
  lines(housing);
  const tops: Vec3[] = [];
  for (const z of [-18, 18]) {
    mast(housing, 84, z);
    tops.push(offset(platform, 84, 40, z));
  }
  add({ name: "walkways", model: housing, poses: [base(platform)], near: 3200 });
  const instruments = add({
    name: "anemometer",
    variant: 1804,
    model: rotor(),
    poses: tops.map((p) => base(p)),
    near: 2700,
    moving: true,
  });
  return (time: number) => {
    instruments.forEach((v, i) => {
      const wind = time * (1.73 + 0.26 * i) + Math.sin(time * 0.72);
      v.model.set(transform(tops[i], [0, wind, 0]));
    });
  };
}
