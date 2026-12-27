import type { Color, Vec3 } from "@crystal/geometry";
import type { Instance } from "@crystal/renderer";
import { sign } from "../quarry/sign.ts";
import {
  amber,
  axial,
  chalk,
  Frame,
  ink,
  iron,
  oxblood,
  saffron,
  sides,
  steel,
  zinc,
} from "./paint.ts";
import type { Yard } from "./yard.ts";

function windscreen(f: Frame) {
  f.hull(
    [
      [8.169, 0, 4.972, 3.341, 5.271],
      [8.413, 0, 4.054, 3.265, 5.761],
      [8.564, 0, 3.721, 2.976, 5.694],
    ],
    ink,
    0.477,
  );
  f.hull(
    [
      [8.272, 0, 4.673, 3.361, 5.537],
      [8.49, 0, 4.415, 3.204, 5.588],
      [8.772, 0, 4.09, 2.981, 5.095],
    ],
    chalk,
    0.45,
  );
  f.pipe(
    [
      [0, 5.986, 12.87],
      [0, 7.341, 11.087],
      [0, 8.277, 9.603],
    ],
    0.093,
    ink,
    6,
  );
  for (const s of sides) {
    const x = 2.228 * s;
    f.pipe(
      [
        [x, 6.023, 12.785],
        [2.437 * s, 7.348, 11.117],
        [2.129 * s, 8.216, 9.693],
      ],
      0.117,
      ink,
    );
    f.pipe(
      [
        [3.693 * s, 6.081, 11.17],
        [3.684 * s, 7.344, 9.815],
        [3.227 * s, 8.248, 8.471],
      ],
      0.115,
      iron,
    );
    f.beam([3.72 * s, 6.062, 5.4], [3.705 * s, 7.335, 6.69], 0.213, 0.271, ink);
    f.beam([3.704 * s, 7.334, 6.69], [3.162 * s, 8.266, 7.56], 0.215, 0.356, ink);
    f.beam([s * 0.293, 6.163, 12.658], [s * 1.628, 6.331, 12.463], 0.054, 0.061, iron);
    f.beam([s * 0.487, 6.236, 12.64], [s * 0.918, 6.071, 12.789], 0.084, 0.065, steel);
    f.beam([s * 0.36, 6.271, 12.538], [s * 1.921, 6.412, 12.335], 0.036, 0.049, steel);
  }
}

function pilot(f: Frame) {
  f.hull(
    [
      [0.252, 0, 14.696, 3.04, 1.035],
      [0.589, 0, 14.594, 3.17, 1.063],
    ],
    zinc,
  );
  f.hull(
    [
      [0.698, 0, 14.756, 3.061, 0.916],
      [1.915, 0, 14.627, 3.294, 0.825],
      [2.511, 0, 14.25, 3.254, 0.994],
    ],
    iron,
    0.55,
  );
  f.hull(
    [
      [1.983, 0, 14.607, 3.332, 0.823],
      [2.163, 0, 14.521, 3.37, 0.927],
      [2.283, 0, 14.509, 3.31, 0.821],
    ],
    saffron,
    0.835,
  );
  f.block([0, 1.373, 15.558], [2.265, 1.641, 0.587], steel, 0.21);
  f.block([0, 1.517, 15.815], [1.461, 0.788, 0.443], iron, 0.143);
  f.drum([0, 1.47, 16.084], 0.531, 0.412, zinc, 0.531, 8, axial);
  f.drum([0, 1.47, 16.295], 0.397, 0.13, steel, 0.397, 8, axial);
  f.block([0, 1.47, 16.374], [0.36, 0.328, 0.13], iron);
  for (const s of sides) {
    f.block([1.417 * s, 1.451, 15.566], [0.413, 1.617, 0.44], steel, 0.058, [0.159, 0, 0]);
    f.block([1.417 * s, 1.289, 15.694], [0.203, 0.472, 0.22], oxblood, 0.061);
    f.block([1.417 * s, 1.813, 15.812], [0.207, 0.133, 0.102], amber);
    for (let i = 0; i < 5; i++) {
      const x = s * (1.93 + i * 0.223);
      f.beam([x, 0.681, 15.693], [x + 0.277 * s, 1.84, 15.487], 0.118, 0.168, steel);
    }
    f.block([2.688 * s, 2.491, 15.166], [0.687, 0.474, 0.641], ink, 0.084, [0, s * 0.443, 0]);
    f.drum([2.714 * s, 2.499, 15.461], 0.155, 0.181, zinc, 0.155, 12, axial);
  }
}

function fascia(f: Frame) {
  f.hull(
    [
      [3.706, 0, 12.991, 3.846, 2.222],
      [4.339, 0, 12.796, 3.865, 2.151],
      [4.526, 0, 12.897, 3.84, 1.934],
    ],
    ink,
    0.84,
  );
  f.block([0, 4.076, 15.131], [1.83, 0.859, 0.382], steel, 0.094, [0.384, 0, 0]);
  f.add(sign("HX-25", 0.257, [0.887, 0.761, 0.54, 0]), [0, 4.096, 15.368], [0.384, 0, 0]);
  for (const s of sides) {
    f.beam([s * 2.156, 4.027, 15.156], [s * 3.784, 4.183, 13.589], 0.142, 0.51, iron);
    for (let i = 0; i < 3; i++) {
      const x = s * (1.183 + i * 0.39);
      f.drum([x, 4.027, 15.085], 0.195, 0.214, zinc, 0.195, 12, axial);
    }
    f.block([s * 3.794, 3.909, 11.567], [0.236, 0.496, 1.99], ink, 0.062);
    f.block([s * 3.915, 3.928, 11.907], [0.077, 0.168, 0.691], amber);
  }
}

function lightbar() {
  const f = new Frame();
  const lens: Color = [1, 1, 1, 0.5];
  for (const s of sides) {
    for (let i = 0; i < 3; i++)
      f.drum([s * (1.183 + i * 0.39), 4.029, 15.199], 0.149, 0.088, lens, 0.149, 12, axial);
    f.beam([s * 2.176, 4.141, 15.249], [s * 3.724, 4.289, 13.749], 0.086, 0.129, lens);
    f.beam([s * 2.226, 3.964, 15.179], [s * 2.96, 4.031, 14.474], 0.13, 0.063, lens);
    f.drum([2.722 * s, 2.497, 15.57], 0.119, 0.123, lens, 0.119, 9, axial);
  }
  return f.finish();
}

export function cabin(yard: Yard, ends: Instance[]) {
  const lamps = ends.map(({ model }): Instance => ({ model }));
  const f = new Frame();
  windscreen(f);
  pilot(f);
  fascia(f);
  yard.add(f.finish(), ends, { moving: true, kind: 2220, range: 1163, shadow: false });
  yard.add(lightbar(), lamps, { moving: true, kind: 2219, range: 1163, shadow: false });
  const head: Vec3 = [0.637, 0.918, 1],
    tail: Vec3 = [0.696, 0.014, 0.003];
  return (eastbound: boolean, darkness: number) => {
    for (const [i, lamp] of lamps.entries()) {
      const front = eastbound === (i === 0);
      lamp.tint = front ? head : tail;
      lamp.emissive = (front ? 0.63 : 0.01) + darkness * (front ? 2.55 : 0.377);
    }
  };
}
