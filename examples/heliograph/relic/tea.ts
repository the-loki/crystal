import { lathe, surface, type Vec3 } from "@crystal/geometry";
import { cedar, greywood } from "./kiosk.ts";
import { pearl } from "./lamps.ts";
import {
  amber,
  ash,
  axial,
  bone,
  chalk,
  Frame,
  iron,
  jade,
  model,
  ochre,
  ore,
  rust,
  sea,
  sides,
  tau,
  type Yard,
} from "./yard.ts";

function cart(f: Frame) {
  const rim = lathe(
    [
      [0.673, -0.09],
      [0.774, -0.093],
      [0.774, 0.093],
      [0.673, 0.09],
      [0.673, -0.09],
    ],
    17,
    iron,
  );
  for (const s of sides) {
    const z = s * 1.089;
    f.add(rim, [0.92, 0.751, z], axial);
    for (let i = 0; i < 5; i++) {
      f.block([0.92, 0.751, z], [1.41, 0.069, 0.084], ochre, 0, [0, 0, (i * Math.PI) / 5]);
    }
    f.drum([0.92, 0.751, z], 0.19, 0.294, rust, 0.16, 9, axial);
    f.block([-1.73, 0.754, s * 0.724], [0.214, 1.57, 0.191], greywood);
    f.beam([-2.07, 1.49, s * 0.71], [-3.78, 1.87, s * 0.78], 0.149, 0.172, cedar);
    f.block([0, 1.842, s * 0.963], [4.44, 0.813, 0.141], jade);
    f.block([s * 2.14, 1.872, 0], [0.193, 0.786, 1.913], rust);
    for (const x of [-1.87, -0.61, 0.64, 1.87]) {
      f.block([x, 1.864, s * 1.047], [0.104, 0.78, 0.089], ochre);
    }
    f.beam([1.53, 1.44, s * 0.711], [0.92, 0.756, s * 0.818], 0.186, 0.237, iron);
    f.block([0, 1.52, s * 0.954], [4.39, 0.172, 0.271], cedar);
  }
  f.drum([0.92, 0.751, 0], 0.085, 2.56, ore, 0.093, 9, axial);
  f.block([0, 1.43, 0], [4.43, 0.249, 1.967], greywood);
  f.block([0, 2.281, 0], [4.61, 0.173, 2.19], cedar);
  f.block([0, 2.373, 0], [4.37, 0.063, 2.11], bone);
  f.drum([-0.63, 1.871, -1.051], 0.283, 0.104, bone, 0.311, 11, axial);
  f.drum([-0.63, 1.871, -1.117], 0.162, 0.086, jade, 0.147, 9, axial);
  f.block([-0.63, 1.827, -1.182], [0.241, 0.154, 0.068], bone);
  f.block([-0.788, 1.836, -1.179], [0.073, 0.087, 0.058], bone);
  for (let i = 0; i < 3; i++)
    f.block([-0.724 + 0.081 * i, 1.989, -1.178], [0.036, 0.117, 0.057], ochre, 0, [0, 0, -0.251]);
}

function parasol(f: Frame) {
  const rim = (u: number, v: number): Vec3 => {
    const a = u * tau,
      rib = Math.sin(6 * a) ** 2;
    return [
      2.29 * v * Math.cos(a),
      5.158 - 0.78 * v * v - 0.126 * v * rib,
      0.13 + 1.61 * v * Math.sin(a),
    ];
  };
  f.drum([0, 3.73, 0.13], 0.081, 2.82, iron, 0.062, 7);
  f.drum([0, 5.17, 0.13], 0.19, 0.36, ochre, 0.081, 8);
  for (let n = 0; n < 12; n++) {
    const col = [0.122, 0.351, 0.322, 0.1] as const;
    f.add(surface(4, 4, (u, v) => rim((n + u) / 12, v), n % 2 ? col : [0.868, 0.291, 0.043, 0.1]));
    f.add(
      surface(
        4,
        1,
        (u, v) => {
          const [x, y, z] = rim((n + u) / 12, 1);
          return [x, y - v * (0.195 + 0.171 * Math.sin(u * Math.PI)), z];
        },
        n % 2 ? [0.914, 0.667, 0.324, 0.1] : col,
      ),
    );
    const p = rim(n / 12, 0.54);
    f.beam([0, 5.11, 0.13], p, 0.061, 0.072, greywood);
    f.beam(p, rim(n / 12, 1), 0.062, 0.072, greywood);
    f.beam([0, 4.19, 0.13], p, 0.048, 0.051, ash);
  }
  f.block([-0.72, 4.22, 0.14], [1.77, 0.088, 0.125], iron);
  f.drum([-1.47, 3.988, 0.14], 0.048, 0.511, ore, 0.043, 6);
  f.drum([-1.47, 3.739, 0.14], 0.317, 0.16, iron, 0.097, 8);
  f.drum([-1.47, 3.437, 0.14], 0.173, 0.48, amber, 0.218, 9);
  f.drum([-1.47, 3.212, 0.14], 0.126, 0.104, ash, 0.227, 9);
}

function samovar(f: Frame) {
  const brass: [number, number, number, number] = [0.847, 0.357, 0.082, 0.8];
  f.add(
    lathe(
      [
        [0.307, 0],
        [0.379, 0.068],
        [0.227, 0.197],
        [0.488, 0.422],
        [0.514, 0.877],
        [0.347, 1.061],
        [0.397, 1.137],
        [0.134, 1.224],
        [0.084, 1.342],
        [0, 1.366],
      ],
      14,
      brass,
    ),
    [1.236, 2.399, -0.12],
  );
  f.drum([1.236, 3.053, -0.12], 0.516, 0.118, sea, 0.523, 14);
  f.pipe(
    [
      [1.213, 2.883, -0.53],
      [1.216, 2.856, -0.897],
      [1.18, 2.746, -0.924],
    ],
    0.059,
    ash,
  );
  f.block([1.19, 2.952, -0.783], [0.251, 0.118, 0.071], ochre);
  for (const s of sides) {
    const x = 1.236 + s * 0.667;
    f.pipe(
      [
        [1.236, 3.333, -0.13],
        [x, 3.282, -0.13],
        [x, 3.015, -0.13],
        [1.236, 2.911, -0.13],
      ],
      0.055,
      ore,
    );
  }
  const cup = lathe(
    [
      [0, 0],
      [0.117, 0],
      [0.148, 0.186],
      [0.15, 0.237],
      [0.124, 0.241],
      [0.094, 0.031],
      [0, 0.031],
    ],
    8,
    chalk,
  );
  for (let i = 0; i < 6; i++) {
    const x = -1.868 + i * 0.351;
    f.add(cup, [x, 2.397, -0.793 + 0.1 * Math.cos(i * 3.4)]);
    f.drum([x, 2.418, -0.793 + 0.1 * Math.cos(i * 3.4)], 0.168, 0.065, jade, 0.181, 9);
  }
  for (const z of [0.047, 0.481]) {
    f.block([-1.157, 2.519, z], [1.32, 0.264, 0.421], cedar);
    for (let j = 0; j < 4; j++)
      f.drum([-1.61 + j * 0.311, 2.728, z], 0.148, 0.314, j % 2 ? jade : ochre, 0.121, 7);
  }
}

export const teaStop = [702.37, -165.193] as const;
export function tea(yard: Yard) {
  const [x, z] = teaStop;
  const f = new Frame();
  cart(f);
  parasol(f);
  samovar(f);
  yard.add(f.finish(), [model(x, 252, z)], 2117);
  yard.lamp([x - 1.3, 255.17, z - 0.474], pearl, 5.32);
}
