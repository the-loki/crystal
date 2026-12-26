import type { Vec3 } from "@crystal/renderer";
import { type Build, bronze, dark, glass, iron, ivory, shade, stone, tag, white } from "./build.ts";
import { lantern, planter } from "./facade.ts";

const midnight: Vec3 = [0.017, 0.059, 0.062],
  green: Vec3 = [0.045, 0.203, 0.172],
  red: Vec3 = [0.724, 0.062, 0.024];
const lit: Vec3 = [1, 0.545, 0.186],
  clear: Vec3 = [0.759, 0.879, 0.712];
const strokes = {
  A: ["06203056", "1444"],
  U: ["000516465550"],
  R: ["06004051524303", "2356"],
  O: ["104051554616050110"],
} as const;
// Draw each stroke in a five-by-six signwriter's grid.
function neon(
  b: Build,
  x: number,
  y: number,
  z: number,
  letter: keyof typeof strokes,
  size: number,
) {
  for (const stroke of strokes[letter]) {
    const pt = (j: number): Vec3 => [
      x + ((Number(stroke[j]) - 2.5) * size) / 6,
      y + ((3 - Number(stroke[j + 1])) * size) / 6,
      z,
    ];
    for (let i = 2; i < stroke.length; i += 2)
      b.beam(pt(i - 2), pt(i), size * 0.084, lit, tag.marquee);
  }
}

function blade(b: Build) {
  b.block(0, 10.557, 5.254, 1.047, 12.135, 2.799, green, tag.copper);
  b.block(0, 10.566, 6.642, 0.894, 11.789, 0.143, midnight, tag.iron);
  for (const side of [-1, 1]) {
    b.block(0.44 * side, 10.491, 6.762, 0.096, 11.932, 0.142, red, tag.marquee);
    b.facing(side * Math.PI * 0.5, side * 0.582, 5.517, () => {
      b.block(0, 10.418, 0, 2.046, 10.758, 0.166, midnight, tag.iron);
      for (const [i, c] of (["A", "U", "R", "O", "R", "A"] as const).entries())
        neon(b, 0, 14.681 - i * 1.682, 0.127, c, 1.266);
      for (const edge of [-1, 1])
        b.block(edge * 1.09, 10.56, 0.013, 0.081, 11.173, 0.106, lit, tag.marquee);
    });
  }
  for (const i of [-1, 0, 1]) {
    b.block(i * 0.287, 15.994, 6.879, 0.115, 1.945 - Math.abs(i) * 0.743, 0.239, lit, tag.marquee);
  }
}

function marquee(b: Build) {
  b.block(0, 4.104, 5.583, 13.937, 1.239, 2.968, midnight, tag.copper);
  for (const y of [3.537, 4.679]) {
    b.block(0, y, 5.624, 14.027, 0.092, 3.051, bronze, tag.gold);
    b.block(0, y, 7.183, 14.037, 0.053, 0.099, lit, tag.marquee);
  }
  b.panel(0, 4.117, 7.127, 6.333, 0.993, white, tag.cinemaSign, 0);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const w = 2.439 - i * 0.318;
      b.block(
        side * (3.61 + w * 0.5),
        3.792 + i * 0.188,
        7.117,
        w,
        0.089,
        0.107,
        i === 0 ? red : lit,
        tag.marquee,
      );
    }
    b.block(side * 5.679, 1.828, 6.47, 0.229, 3.533, 0.258, bronze, tag.gold);
    b.facing(side * Math.PI * 0.5, side * 6.981, 5.699, () =>
      b.panel(0, 4.128, 0.069, 2.561, 0.668, white, tag.cinemaSign, 0),
    );
  }
  if (b.far) return;
  for (let i = -19; i <= 19; i++) {
    for (const z of [4.691, 6.899])
      b.block(i * 0.343, 3.464, z, 0.083, 0.07, 0.107, lit, tag.marquee);
  }
  for (const side of [-1, 1]) {
    b.block(5.671 * side, 1.85, 6.611, 0.107, 2.521, 0.043, clear, tag.marquee);
    b.block(5.67 * side, 0.488, 6.47, 0.386, 0.831, 0.394, green, tag.copper);
  }
}

function tickets(b: Build) {
  if (b.far) return;
  b.panel(0, 2.381, 5.54, 1.581, 0.19, lit, tag.marquee);
  b.block(0, 2.492, 5.353, 1.691, 0.143, 0.142, midnight, tag.copper);
  for (let i = -3; i <= 3; i++) {
    b.block(i * 0.219, 0.615, 5.386, 0.069, 0.653, 0.123, bronze, tag.gold);
  }
  for (const side of [-1, 1]) {
    for (const x of [0.289, 0.724])
      b.block(side * x, 1.68, 5.438, 0.063, 1.234, 0.068, bronze, tag.gold);
    b.block(side * 0.53, 1.554, 5.486, 0.386, 0.591, 0.025, midnight, tag.menu);
    for (const z of [5.183, 6.719]) {
      b.lathe(
        2.071 * side,
        z,
        [
          [0.018, 0.147],
          [0.051, 0.151],
          [0.128, 0.055],
          [0.891, 0.041],
          [0.968, 0.082],
          [1.038, 0.038],
        ],
        b.near ? 11 : 6,
        bronze,
        tag.gold,
      );
    }
    const bend = (t: number): Vec3 => [
      2.071 * side,
      0.891 - 0.249 * 4 * t * (1 - t),
      5.183 + 1.536 * t,
    ];
    const n = b.near ? 12 : 5;
    for (let i = 0; i < n; i++) b.beam(bend(i / n), bend((i + 1) / n), 0.055, red, tag.velvet);
    const edge = (t: number): Vec3 => [
      side * (2.071 + t * 2.889),
      0.882 - 0.34 * 4 * t * (1 - t),
      6.719 - 0.7 * t,
    ];
    for (let i = 0; i < n; i++) b.beam(edge(i / n), edge((i + 1) / n), 0.052, red, tag.velvet);
    b.lathe(
      4.96 * side,
      6.019,
      [
        [0.018, 0.141],
        [0.087, 0.144],
        [0.143, 0.056],
        [0.881, 0.043],
        [0.976, 0.089],
        [1.033, 0.031],
      ],
      b.near ? 11 : 6,
      bronze,
      tag.gold,
    );
  }
}

function foyer(b: Build) {
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const x = side * (1.137 + i * 1.195);
      b.panel(x, 1.816, 4.019, 1.134, 3.094, glass, tag.foyer);
      b.block(x + side * 0.593, 1.839, 4.065, 0.064, 3.214, 0.116, bronze, tag.gold);
      if (b.near) b.block(x + side * 0.301, 1.306, 4.139, 0.059, 0.754, 0.061, bronze, tag.gold);
    }
    for (const x of [7.533, 9.512]) {
      b.block(side * x, 1.964, 4.138, 1.805, 2.872, 0.24, midnight, tag.copper);
      b.panel(side * x, 1.964, 4.276, 1.614, 2.672, bronze, tag.gold);
      b.panel(side * x, 1.964, 4.301, 1.466, 2.558, x > 9 ? lit : clear, tag.bill);
    }
    if (!b.far) {
      b.facing(0, side * 6.025, 4.122, () => lantern(b, 0, 2.545));
      planter(b, side * 8.481, 0.254, 4.748, 2.586, red);
    }
  }
  b.block(0, 1.179, 4.653, 1.545, 2.331, 1.418, green, tag.copper);
  b.block(0, 1.667, 4.823, 1.578, 1.194, 1.156, glass, tag.glass);
  b.block(0, 1.037, 4.949, 1.816, 0.127, 1.301, bronze, tag.gold);
  b.block(0, 2.418, 4.591, 1.881, 0.194, 1.814, bronze, tag.gold);
  b.block(0, 0.062, 5.312, 3.964, 0.145, 2.755, shade(red, 0.671), tag.shade);
}

function gallery(b: Build) {
  for (const side of [-1, 1]) {
    b.block(8.49 * side, 6.147, 0.382, 5.014, 12.238, 7.723, ivory, tag.marble);
    for (let i = 0; i < 6; i++) {
      const x = side * (6.679 + i * 0.718);
      b.panel(x, 8.186, 4.327, 0.524, 6.033, green, tag.copper);
      if (!b.far) {
        b.block(x, 8.194, 4.413, 0.081, 6.116, 0.084, bronze, tag.gold);
        b.block(x, 8.194, 4.47, 0.043, 5.981, 0.038, clear, tag.marquee);
      }
    }
    for (let i = 0; i < 4; i++) {
      const x = side * (1.427 + i * 1.111);
      b.block(x, 9.382, 4.294, 0.935, 8.211 - i * 0.714, 0.425, green, tag.copper);
      b.panel(x, 9.369, 4.526, 0.595, 7.466 - i * 0.695, glass, tag.glass);
      b.block(x, 9.337, 4.596, 0.062, 7.299 - i * 0.683, 0.103, bronze, tag.gold);
    }
    for (let j = 0; j < 3; j++) {
      b.block(
        side * 8.574,
        11.591 + j * 0.372,
        0.199,
        5.31 - j * 0.204,
        0.269,
        8.616 - j * 0.213,
        j === 1 ? green : white,
        tag.marble,
      );
    }
    b.facing(side * Math.PI * 0.5, side * 10.996, 0.213, () => {
      for (let i = -1; i <= 1; i++) {
        b.panel(i * 2.475, 6.774, 0.187, 1.779, 7.515, green, tag.copper);
        b.panel(i * 2.475, 6.774, 0.196, 1.521, 7.113, lit, tag.bill);
      }
    });
  }
}

export function theatre(b: Build) {
  b.block(0, -1.602, 0, 22.114, 3.205, 9.099, stone, tag.stone);
  b.block(0, -0.217, 1.658, 22.44, 0.442, 10.646, ivory, tag.paving);
  b.block(0, 5.78, -0.215, 21.713, 11.568, 8.327, midnight, tag.plaster);
  for (let i = 0; i < 4; i++)
    b.block(
      0,
      11.699 + i * 0.711,
      -0.171,
      15.324 - i * 2.45,
      0.737,
      8.109 - i * 0.377,
      ivory,
      tag.marble,
    );
  for (let i = 0; i < 5; i++)
    b.block(0, -0.085 - i * 0.144, 7.083 + i * 0.281, 12.856, 0.148, 0.304, white, tag.marble);
  tickets(b);
  gallery(b);
  foyer(b);
  marquee(b);
  blade(b);
  b.block(0, 0.23, 6.871, 3.479, 0.058, 0.157, dark, tag.iron);
  b.block(0, 0.103, 6.879, 3.424, 0.209, 0.162, iron, tag.iron);
}
