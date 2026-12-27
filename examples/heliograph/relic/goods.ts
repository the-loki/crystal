import { type Color, lathe, sphere } from "@crystal/geometry";
import { cedar, greywood } from "./kiosk.ts";
import {
  across,
  ash,
  axial,
  bone,
  chalk,
  type Frame,
  iron,
  jade,
  ochre,
  ore,
  rust,
  sides,
  slate,
  tau,
} from "./yard.ts";

const turquoise: Color = [0.052, 0.42, 0.36, 0.7];
const terra: Color = [0.682, 0.167, 0.064, 0.9];
const pears: Color = [0.491, 0.62, 0.049, 0.9];
const squash: Color = [0.937, 0.342, 0.024, 0.9];

// One metre-high slatted tray. Products rest on the recessed top.
function stand(f: Frame, x: number, z: number) {
  for (const d of sides) {
    f.block([x + 1.29 * d, 0.59, z], [0.143, 1.16, 1.09], greywood);
    f.block([x, 1.04, z + d * 0.531], [2.81, 0.264, 0.113], cedar);
    f.block([x, 0.37, z + d * 0.48], [2.73, 0.153, 0.141], greywood);
  }
  f.block([x, 0.891, z], [2.76, 0.135, 1.13], iron);
}

function pottery(f: Frame) {
  stand(f, -1.67, 4.87);
  const jar = lathe(
    [
      [0, 0],
      [0.21, 0],
      [0.312, 0.23],
      [0.282, 0.48],
      [0.105, 0.62],
      [0.112, 0.73],
      [0.146, 0.75],
      [0.135, 0.83],
      [0.081, 0.83],
      [0.077, 0.74],
    ],
    8,
    terra,
  );
  const bottle = lathe(
    [
      [0, 0],
      [0.172, 0],
      [0.15, 0.59],
      [0.068, 0.664],
      [0.069, 0.91],
      [0.091, 0.95],
      [0.053, 1],
    ],
    7,
    turquoise,
  );
  for (let j = 0; j < 4; j++) {
    const x = -2.61 + j * 0.63;
    f.add(jar, [x, 0.957, 4.81], [0, j * 1.17, 0]);
    f.drum([x, 1.32, 4.81], 0.307, 0.091, j % 2 === 1 ? bone : jade, 0.298, 8);
    f.add(bottle, [x + 0.19, 1.676, 2.98]);
    f.add(bottle, [x + 0.38, 3.261, -1.27]);
  }
  f.pipe(
    [
      [3.35, 3.11, 1.98],
      [3.51, 3.56, 1.98],
      [4.22, 3.59, 1.98],
      [4.22, 3.59, 2.92],
      [4, 2.1, 2.99],
    ],
    0.112,
    rust,
  );
  for (const x of [2.63, 3.61]) {
    f.drum([x, 1.39, 4.19], 0.607, 2.81, turquoise, 0.49, 9);
    for (const y of [0.39, 2.13])
      f.drum([x, y, 4.19], y < 1 ? 0.647 : 0.563, 0.154, ore, y < 1 ? 0.647 : 0.563, 9);
    f.drum([x, 2.74, 4.19], 0.371, 0.35, iron, 0.143, 7);
    f.drum([x, 2.98, 4.19], 0.221, 0.122, ochre, 0.23, 6);
    f.drum([x, 1.53, 4.71], 0.32, 0.07, bone, 0.31, 9, axial);
    f.drum([x, 1.53, 4.75], 0.18, 0.059, jade, 0.14, 8, axial);
  }
  f.drum([0.83, 0.72, 4.66], 0.573, 1.51, ore, 0.632, 9);
  f.drum([0.83, 1.38, 4.66], 0.684, 0.13, bone, 0.684, 9);
  f.drum([0.83, 1.53, 4.66], 0.593, 0.21, jade, 0.421, 9);
}

function wheels(f: Frame) {
  stand(f, 0.037, 4.69);
  for (const x of [-2.98, 2.81]) {
    const direction = x < 0 ? -1 : 1;
    const z = x < 0 ? 4.28 : 4.92;
    f.drum([x, 1.26, z], 1.28, 0.68, iron, 1.27, 14, axial);
    f.drum([x, 1.26, z + 0.32], 0.92, 0.19, slate, 0.87, 13, axial);
    f.drum([x, 1.26, z + 0.39], 0.63, 0.146, ash, 0.656, 12, axial);
    f.drum([x, 1.26, z + 0.46], 0.31, 0.17, rust, 0.194, 8, axial);
    for (let j = 0; j < 8; j++) {
      const a = (j * tau) / 8;
      f.block(
        [x + 0.58 * Math.cos(a), 1.26 + 0.58 * Math.sin(a), z + 0.47],
        [0.64, 0.119, 0.15],
        ochre,
        0,
        [0, 0, a],
      );
    }
    f.beam([x + direction * 0.71, 1.47, 3.91], [x + direction * 0.68, 3.11, 3.49], 0.18, 0.31, ore);
  }
  for (let i = 0; i < 4; i++) {
    const x = -0.88 + i * 0.56;
    f.drum([x, 1.31, 4.73], 0.254, 0.764, i % 2 ? jade : ore, 0.26, 8);
    f.drum([x, 1.78, 4.73], 0.084, 0.366, bone, 0.077, 7);
    f.drum([x, 1.96, 4.73], 0.182, 0.173, ash, 0.194, 7);
  }
  for (let j = 0; j < 3; j++) {
    const z = 0.31 + j * 0.67;
    f.block([-4.91, 1.31, z], [0.43, 2.73, 0.45], iron);
    f.drum([-4.91, 2.73, z], 0.266, 0.188, bone, 0.22, 8);
  }
}

function produce(f: Frame) {
  const fruit = [
    sphere(0.164, 6, 4, pears),
    sphere(0.171, 6, 4, squash),
    sphere(0.145, 6, 4, terra),
  ];
  for (const x of [-2.59, 0.52]) {
    stand(f, x, 4.73);
    for (let i = 0; i < 2; i++)
      for (let j = 0; j < 7; j++) {
        const k = Number(x < 0) + (j < 3 ? 1 : 0);
        f.add(
          fruit[(k + i) % 3],
          [x - 0.99 + j * 0.334, 1.104, 4.52 + 0.346 * i],
          [0, i * 0.31, j * 0.535],
        );
        if (!i && j % 3 !== 2) f.add(fruit[k], [x - 0.824 + j * 0.334, 1.381, 4.69]);
      }
  }
  for (const x of [-4, -2, 0, 2]) {
    f.block([x, 3.37, 2.93], [0.053, 1.69, 0.064], iron);
    for (let i = 0; i < 3; i++)
      f.add(fruit[i], [x + 0.094 * Math.cos(i * 2.8), 3.29 - 0.21 * i, 2.91]);
  }
  f.drum([3.36, 1.73, 3], 0.861, 0.21, ore, 0.836, 9);
  f.drum([3.36, 1.89, 3], 0.697, 0.254, bone, 0.211, 8);
  for (let i = 0; i < 4; i++)
    f.drum(
      [3.3, 0.156 + 0.329 * i, 4.67],
      0.164,
      1.85,
      [ore, jade, greywood, chalk][i],
      0.176,
      7,
      across,
    );
}

export function trade(f: Frame, style: number) {
  if (style === 0) pottery(f);
  else if (style === 1) wheels(f);
  else produce(f);
}
