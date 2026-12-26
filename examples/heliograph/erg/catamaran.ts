import { surface, type Vec3 } from "@crystal/geometry";
import { axial, Frame, iron, ivory, steel, windowpane } from "../solar/frame.ts";
import {
  bronze,
  carbon,
  ember,
  ice,
  linen,
  mint,
  saffron,
  sides,
  teal,
  vermilion,
} from "./yard.ts";

function runner() {
  const h = new Frame(),
    d = new Frame();
  h.hull(
    [
      [-15, 0, -0.91, 1.39, 0.481],
      [-9, 0, -0.482, 1.877, 0.614],
      [7, 0, -0.518, 1.386, 0.681],
      [13, 0, -1.401, 1.024, 0.628],
      [17, 0, -3.675, 0.227, 0.258],
    ],
    carbon,
  );
  d.add(h.finish(), [0, 0, 0], axial);
  d.hull(
    [
      [0.421, 0, -1, 1.452, 9.721],
      [2.476, 0, -1.66, 1.673, 8.915],
      [3.009, 0, -3, 1.51, 5.373],
    ],
    teal,
  );
  d.drum([0, 1.789, -11.049], 1.661, 6.167, iron, 1.373, 10, axial);
  d.drum([0, 1.788, -14.176], 1.383, 0.483, ice, 1.286, 10, axial);
  d.pipe(
    [
      [0, 0.981, 3],
      [0, 1.646, 11],
      [0, 3.746, 17],
    ],
    0.39,
    saffron,
  );
  for (const z of [-7, 5]) d.block([0, 3.151, z], [1.731, 3.472, 3.731], bronze);
  return d.finish();
}
function hull() {
  const h = new Frame(),
    d = new Frame();
  h.hull(
    [
      [-16, 0, 0.461, 2.644, 1.738],
      [-9, 0, 0.181, 4.334, 2.154],
      [7, 0, 0.235, 3.63, 1.98],
      [15, 0, -1.716, 2.193, 1.71],
      [22, 0, -5.02, 0.316, 0.552],
    ],
    ivory,
    0.563,
  );
  d.add(h.finish(), [0, 0, 0], axial);
  d.hull(
    [
      [1.61, 0, -4, 3.017, 6.761],
      [3.417, 0, -5, 2.821, 5.83],
    ],
    windowpane,
  );
  d.hull(
    [
      [3.455, 0, -5, 3.175, 6.217],
      [4.391, 0, -6, 2.36, 5.741],
    ],
    mint,
  );
  for (const s of sides) {
    d.pipe(
      [
        [s * 3.297, 0.18, -14],
        [s * 4.336, 0.07, -8],
        [s * 3.913, 0.32, 6],
        [s * 1.982, 3.63, 17],
      ],
      0.444,
      vermilion,
    );
    for (const z of [-7, 5]) d.beam([s * 2, 0.142, z], [s * 8.317, -1.548, z], 1.323, 1.576, teal);
    d.drum([s * 2.115, 2.721, -12.178], 0.66, 2.828, iron, 0.624, 8);
    d.drum([s * 2.115, 4.173, -12.178], 0.71, 0.331, ember, 0.711, 8);
  }
  return d.finish();
}

function wing(u: number, v: number): Vec3 {
  const z = -18.17 + 34.77 * u + v * (10.44 - 24.3 * u);
  const x = 3.5 + 8.52 * Math.sin(Math.PI * u) + v * 3.17 - 4 * u;
  const y = 5.17 + 41.319 * v - 12.17 * v * (1 - u);
  return [x, y, z];
}
function lines() {
  const d = new Frame();
  d.beam([0, 0.171, 5], wing(1, 1), 1.07, 1.121, teal);
  d.beam([0, 1, 3], wing(1, 0), 0.818, 0.98, teal);
  d.beam([0, 1.93, -13], wing(0, 0), 0.565, 0.614, carbon);
  d.pipe([[0, 5.018, 22], wing(1, 1), [0, 1.23, -16]], 0.143, iron, 5);
  d.drum(wing(1, 1), 0.654, 1.779, ice, 0.29, 8);
  for (const u of [0, 1]) d.pipe([wing(u, 0), wing(u, 1)], u ? 0.475 : 0.253, bronze, 6);
  for (let j = 0; j <= 5; j++) {
    d.pipe(
      Array.from({ length: 13 }, (_, i) => wing(i / 12, j / 5)),
      j % 5 ? 0.131 : 0.419,
      j % 5 ? steel : carbon,
      5,
    );
  }
  return d.finish();
}
function tether() {
  const d = new Frame();
  for (const s of sides) {
    d.pipe(
      [
        [s * 3.77, 0.211, -9.31],
        [s * 8.1, -0.72, -7.34],
        [s * 10.79, 6.21, -5.43],
        [s * 11.3, 7.01, -4.911],
      ],
      0.263,
      teal,
      6,
    );
    d.pipe(
      [
        [s * 3.5, 1.14, 7.416],
        [s * 8.78, -0.81, 5.163],
        [s * 11.3, 7.01, -4.911],
      ],
      0.293,
      bronze,
      6,
    );
    d.drum([s * 11.34, 7.183, -4.911], 0.426, 0.653, ice, 0.383, 7);
    d.pipe([[s * 11.34, 7.183, -4.911], wing(0.957, 0.795)], 0.066, carbon, 5);
    d.beam([s * 6.851, -1.353, -7], [s * 6.851, -1.352, 5], 0.409, 0.481, iron);
    d.block([s * 3.554, 1.114, 4.472], [0.477, 1.911, 5.359], saffron, 0.116);
    d.block([s * 3.99, 1.115, 4.471], [0.46, 1.631, 3.341], teal);
    for (let i = 0; i < 5; i++)
      d.block([s * 4.228, 1.19, 3.32 + i * 0.583], [0.163, 1.13, 0.211], steel, 0, [0.34, 0, 0]);
    d.block([s * 3.323, 2.126, -6.912], [0.262, 0.231, 9.415], bronze);
    d.pipe(
      [
        [s * 3.316, -1.21, -11.884],
        [s * 6.211, 0.428, -15.654],
        [s * 7.413, 2.341, -18.04],
      ],
      0.321,
      iron,
    );
  }
  return d.finish();
}
export function catamaran() {
  return {
    trim: tether(),
    ski: runner(),
    deck: hull(),
    lines: lines(),
    canvas: surface(12, 10, wing, linen),
  };
}
