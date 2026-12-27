import type { Instance } from "@crystal/renderer";
import { sign } from "../quarry/sign.ts";
import {
  across,
  chalk,
  Frame,
  glass,
  ice,
  iron,
  oxblood,
  saffron,
  sides,
  steel,
  wine,
  zinc,
} from "./paint.ts";
import type { Yard } from "./yard.ts";

function rack() {
  const f = new Frame();
  for (const s of sides) {
    const d = s * 6.31;
    f.hull(
      [
        [2.414, 0, d, 3.436, 1.119],
        [2.938, 0, d, 3.425, 1.148],
        [4.191, 0, d, 3.122, 0.736],
      ],
      steel,
    );
    for (const t of sides) {
      f.beam([3.372 * t, 2.76, d], [3.223 * t, 4.416, d], 0.283, 0.416, iron);
      f.block([3.296 * t, 4.381, d], [0.359, 1.478, 0.811], iron);
      f.block([3.471 * t, 4.878, d], [0.144, 0.266, 0.761], saffron);
      f.block([2.736 * t, 2.762, s * 11.877], [0.995, 1.274, 1.124], wine);
    }
    f.block([s * 2.839, 2.698, 0], [0.513, 0.453, 24.42], iron);
    f.block([s * 3.166, 5.323, 0], [0.184, 1.621, 4.838], steel, 0.081);
    f.block([s * 3.276, 5.298, 0], [0.113, 1.419, 4.608], wine);
    f.add(sign("H2O", 0.877, chalk), [s * 3.377, 5.344, 0], [0, (s * Math.PI) / 2, 0]);
    f.block([s * 3.031, 4.194, s * 2.904], [0.371, 0.672, 0.672], saffron, 0.032, [
      Math.PI / 4,
      0,
      0,
    ]);
    f.block([s * 1.789, 8.142, 0], [0.722, 0.221, 19.618], iron);
    f.block([s * 2.061, 8.684, 0], [0.102, 0.127, 19.653], zinc);
    for (let j = 0; j < 7; j++) {
      f.block([s * 2.047, 8.114, (j - 3) * 3.235], [0.146, 1.226, 0.127], steel);
    }
  }
  return f.finish();
}

function manifold() {
  const f = new Frame();
  f.pipe(
    [
      [-1.25, 7.77, -10.76],
      [-1.25, 8.254, -10.12],
      [-1.25, 8.362, 10.119],
      [-1.25, 7.823, 10.634],
    ],
    0.163,
    iron,
    8,
  );
  f.pipe(
    [
      [1.177, 7.696, -10.862],
      [1.177, 8.413, -10.193],
      [1.177, 8.413, 10.114],
      [1.177, 7.872, 10.583],
    ],
    0.114,
    oxblood,
  );
  for (const s of sides) {
    const z = s * 2.947;
    f.drum([0, 8.397, z], 0.947, 0.284, steel, 0.947, 24);
    f.drum([0, 8.559, z], 0.797, 0.174, zinc, 0.797, 24);
    f.drum([0, 8.67, z], 0.617, 0.137, wine, 0.617, 16);
    for (const x of sides) f.block([0.829 * x, 8.542, z], [0.313, 0.269, 0.491], saffron);
    f.block([0, 8.769, z], [0.134, 0.134, 0.926], iron);
    f.block([0, 8.746, z], [0.91, 0.123, 0.134], iron);
    f.drum([s * 3.064, 4.188, -s * 3.174], 0.571, 0.721, steel, 0.571, 16, across);
    f.drum([s * 3.427, 4.188, -s * 3.174], 0.468, 0.149, zinc, 0.468, 16, across);
    f.drum([s * 3.502, 4.188, -s * 3.174], 0.347, 0.132, glass, 0.347, 16, across);
    for (let i = 0; i < 3; i++)
      f.block([s * 3.575, 4.083 + i * 0.121, -s * 3.174], [0.027, 0.052, 0.332], ice);
    const d = s * 9.121;
    for (const t of sides) {
      f.pipe(
        [
          [3.06 * s, 2.496, d + t * 0.46],
          [3.46 * s, 2.882, d + t * 0.46],
          [3.47 * s, 6.069, d + t * 0.46],
          [2.877 * s, 7.55, d + t * 0.46],
          [2.013 * s, 8.427, d + t * 0.46],
        ],
        0.078,
        zinc,
      );
    }
    for (let j = 0; j < 10; j++) {
      const y = 2.955 + 0.557 * j;
      const x = 3.47 - 0.402 * Math.max(0, y - 6.062) - 0.567 * Math.max(0, y - 7.535);
      f.block([s * x, y, d], [0.212, 0.129, 1.081], j === 9 ? saffron : steel);
    }
  }
  return f.finish();
}

export function water(yard: Yard, tanks: Instance[]) {
  const moving = { moving: true, shadow: false };
  yard.add(rack(), tanks, { ...moving, kind: 2228, range: 713 });
  yard.add(manifold(), tanks, { ...moving, kind: 2229, range: 207 });
}
