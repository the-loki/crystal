import type { Vec3 } from "@crystal/renderer";
import {
  type Build,
  bronze,
  dark,
  glass,
  iron,
  ivory,
  shade,
  stone,
  tag,
  tau,
  white,
  wood,
} from "./build.ts";
import { lantern, planter } from "./facade.ts";

const patina: Vec3 = [0.047, 0.236, 0.227];
const sandstone: Vec3 = [0.78, 0.508, 0.268];
const enamel: Vec3 = [0.063, 0.096, 0.111];
const geranium: Vec3 = [0.741, 0.037, 0.033];
const floor = (i: number) => 4.42 + 3.26 * i;

function fenestration(b: Build, x: number, y: number, w: number, arched = false) {
  if (b.far) {
    b.panel(x, y, 0.114, w + 0.151, 2.421, enamel, tag.window);
    return;
  }
  b.panel(x, y, 0.068, w + 0.179, 2.531, ivory, tag.marble);
  b.panel(x, y, 0.096, w, 2.337, b.far ? enamel : glass, tag.glass);
  if (arched) b.arch(x, y + 0.789, 0.131, w * 0.505, 0.093, white, tag.marble, false, 0.652);
  if (b.far) return;
  for (const u of [-0.174, 0.174]) b.panel(x + w * u, y, 0.138, 0.048, 2.385, iron, tag.iron);
  b.panel(x, y + 0.58, 0.159, w + 0.054, 0.06, iron, tag.iron);
  if (!b.near) return;
  b.block(x, y - 1.253, 0.154, w + 0.244, 0.112, 0.267, white, tag.marble);
  b.block(x, y + 1.271, 0.164, w + 0.174, 0.106, 0.192, ivory, tag.marble);
}

function cupola(b: Build, x: number) {
  const y = floor(5) + 0.24;
  const detail = b.far ? 16 : b.near ? 32 : 24;
  const dome: [number, number][] = [
    [y, 3.896],
    [y + 0.453, 4.006],
    [y + 1.527, 3.505],
    [y + 2.725, 3.047],
    [y + 3.8, 2.264],
    [y + 4.537, 1.521],
    [y + 4.852, 0.632],
  ];
  b.lathe(x, 0.177, dome, detail, patina, tag.copper);
  b.lathe(
    x,
    0.177,
    [
      [y + 4.761, 0.699],
      [y + 4.935, 0.768],
      [y + 5.127, 0.473],
      [y + 5.483, 0.396],
      [y + 5.666, 0.54],
      [y + 5.806, 0.24],
      [y + 6.71, 0.031],
    ],
    12,
    bronze,
    tag.gold,
  );
  if (!b.far)
    for (let i = 0; i < 16; i++) {
      const a = (i * tau) / 16;
      const rib = dome.map(
        ([h, r]): Vec3 => [x + (r + 0.045) * Math.sin(a), h, 0.177 + (r + 0.045) * Math.cos(a)],
      );
      for (let j = 1; j < rib.length; j++)
        b.beam(rib[j - 1], rib[j], 0.059, shade(patina, 1.6), tag.copper);
    }
  for (const side of [-1, 1]) {
    b.facing(side * 0.623, x + side * 2.114, 3.075, () => {
      b.block(0, y + 1.017, 0, 1.271, 1.917, 0.85, patina, tag.copper);
      b.arch(0, y + 1.421, 0.446, 0.024, 0.529, glass, tag.glass, true);
      b.arch(0, y + 1.421, 0.479, 0.553, 0.115, bronze, tag.gold, true);
    });
  }
}

function rotunda(b: Build, side: number) {
  const x = 13.209 * side,
    r = 3.995,
    z = 0.177;
  b.lathe(
    x,
    z,
    [
      [-0.07, r],
      [floor(5), r],
    ],
    16,
    sandstone,
    tag.plaster,
  );
  for (let i = 0; i <= 5; i++) {
    const y = floor(i);
    const apron = i === 0 || i === 5;
    const e = r + (apron ? 0.375 : 0.19);
    b.lathe(
      x,
      z,
      [
        [y - 0.178, r - 0.05],
        [y - 0.095, e],
        [y + 0.108, e],
        [y + 0.141, r - 0.052],
      ],
      16,
      white,
      tag.marble,
    );
    if (apron)
      b.lathe(
        x,
        z,
        [
          [y + 0.117, e + 0.014],
          [y + 0.225, e + 0.019],
          [y + 0.232, r - 0.31],
        ],
        16,
        bronze,
        tag.gold,
      );
  }
  for (let i = -1; i < 9; i++) {
    const a = (((i + 0.5) * tau) / 16) * side;
    const d = r * Math.cos(Math.PI / 16);
    b.facing(a, x + d * Math.sin(a), z + d * Math.cos(a), () => {
      b.panel(0, 1.985, 0.064, 1.227, 3.714, enamel, tag.studio);
      b.arch(0, 2.948, 0.11, 0.565, 0.19, white, tag.marble);
      for (let j = 0; j < 5; j++) fenestration(b, 0, floor(j) + 1.616, 1.062, j === 4);
      if (!b.far) b.block(0.699, 10.351, 0.115, 0.137, 20.656, 0.131, ivory, tag.marble);
    });
  }
  cupola(b, x);
}

function facade(b: Build) {
  const y = floor(5);
  b.block(0, y * 0.5, -0.424, 24.59, y, 8.324, sandstone, tag.plaster);
  b.block(0, y + 0.163, -0.458, 23.78, 0.483, 8.697, white, tag.marble);
  b.block(0, y + 0.327, -0.486, 21.265, 1.221, 7.271, patina, tag.copper);
  for (let i = 0; i < 5; i++) {
    const h = floor(i);
    b.block(0, h - 0.052, 3.968, 21.136, 0.237, 1.471, white, tag.marble);
    b.block(0, h + 0.094, 4.624, 20.97, 0.075, 0.245, bronze, tag.gold);
    for (let j = -4; j <= 4; j++) {
      const x = j * 2.346;
      b.facing(0, x, 3.742, () => fenestration(b, 0, h + 1.634, 1.381, i === 4));
      if (!b.far) {
        for (const side of [-1, 1])
          b.panel(x + side * 0.925, h + 1.665, 3.823, 0.292, 2.326, patina, tag.blind);
        if (b.near && (i + j) % 4 === 0) planter(b, x, h + 0.429, 4.331, 1.062, geranium);
      }
    }
    b.block(0, h + 0.954, 4.563, 20.876, 0.064, 0.081, iron, tag.iron);
    if (!b.far)
      for (let j = -43; j <= 43; j++)
        b.panel(j * 0.242, h + 0.553, 4.561, 0.036, 0.814, iron, tag.iron);
    for (const x of [-7.04, 0, 7.04])
      b.block(x, h + 1.617, 4.478, 0.186, 3.02, 0.219, ivory, tag.marble);
  }
  b.block(0, y + 0.197, 3.936, 9.665, 1.417, 0.521, patina, tag.copper);
  b.panel(0, y + 0.207, 4.221, 9.289, 1.259, white, tag.sign, 11);
}

function arcade(b: Build) {
  for (let i = -3; i <= 3; i++) {
    const x = i * 3.044;
    b.panel(x, 2.037, 3.851, 2.834, 3.685, glass, tag.studio);
    b.arch(x, 2.784, 4.796, 1.276, 0.292, white, tag.marble);
    if (!b.far) {
      b.arch(x, 2.784, 4.824, 1.192, 0.097, bronze, tag.gold);
      b.block(x, 1.996, 3.921, 0.068, 3.719, 0.084, wood, tag.wood);
    }
  }
  for (let i = 0; i <= 7; i++) {
    const x = (i - 3.5) * 3.044;
    b.lathe(
      x,
      4.617,
      [
        [0.05, 0.287],
        [0.322, 0.287],
        [0.467, 0.194],
        [2.49, 0.147],
        [2.713, 0.24],
        [2.812, 0.255],
      ],
      b.far ? 6 : 12,
      ivory,
      tag.marble,
    );
    b.block(x, 2.737, 4.617, 0.564, 0.298, 0.562, white, tag.marble);
    if (b.near && i % 3 === 2) b.facing(0, x, 4.87, () => lantern(b, 0, 2.12));
  }
  b.block(0, 3.126, 5.28, 7.221, 0.27, 3.091, patina, tag.copper);
  b.block(0, 3.081, 6.84, 7.397, 0.282, 0.132, bronze, tag.gold);
  b.block(0, 3.819, 5.663, 6.113, 1.096, 0.212, wood, tag.wood);
  b.panel(0, 3.812, 5.821, 5.94, 1.026, white, tag.sign, 6);
  for (const side of [-1, 1]) {
    b.lathe(
      side * 3.109,
      6.442,
      [
        [0.0, 0.123],
        [3.072, 0.096],
      ],
      8,
      bronze,
      tag.gold,
    );
  }
  b.block(0, 0.043, 5.41, 6.706, 0.083, 3.035, dark, tag.dark);
  for (let j = 0; j < 8; j++)
    b.block(0, -0.104 - j * 0.178, 6.098 + j * 0.218, 7.024, 0.177, 1.227, stone, tag.marble);
}

export function rivieraHotel(b: Build) {
  b.block(0, -2.11, 0, 35.28, 4.22, 9.226, stone, tag.stone);
  b.block(0, -0.123, 0.132, 35.419, 0.247, 9.774, white, tag.paving);
  facade(b);
  rotunda(b, 1);
  rotunda(b, -1);
  arcade(b);
}
