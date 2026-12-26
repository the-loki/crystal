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
  terra,
  white,
  wood,
} from "./build.ts";
import { lantern } from "./facade.ts";

const plaster: Vec3 = [0.852, 0.672, 0.363];
const jade: Vec3 = [0.057, 0.324, 0.273];

function cross(b: Build, y: number, z: number, s: number) {
  b.block(0, y + s, z, s * 0.172, s * 2.72, s * 0.148, bronze, tag.gold);
  b.block(0, y + s * 1.487, z, s * 1.41, s * 0.168, s * 0.15, bronze, tag.gold);
}

function portal(b: Build, x: number, y: number, r: number, h: number, door: boolean) {
  const top = y + h;
  b.panel(x, y + h * 0.5, 0.043, 2 * r, h, dark, tag.dark);
  b.arch(x, top, 0.048, 0.01, r, dark, tag.dark);
  b.arch(x, top, 0.071, r, 0.221, white, tag.marble);
  for (const s of [-1, 1]) {
    b.block(x + s * (r + 0.11), y + h * 0.5, 0.066, 0.22, h, 0.167, ivory, tag.marble);
    b.block(x + s * (r + 0.11), top, 0.092, 0.349, 0.21, 0.244, white, tag.marble);
  }
  if (y > 18) {
    b.block(x, y + h * 0.47, 0.084, 1.79 * r, 0.115, 0.142, wood, tag.wood);
    b.lathe(
      x,
      0.171,
      [
        [y + 0.85, 0.457],
        [y + 0.965, 0.484],
        [y + 1.114, 0.318],
        [y + 1.596, 0.258],
        [y + 1.677, 0.06],
      ],
      10,
      bronze,
      tag.gold,
    );
    b.block(x, y + 0.824, 0.337, 0.14, 0.231, 0.131, iron, tag.iron);
    return;
  }
  if (!door) {
    b.panel(x, y + h * 0.448, 0.055, 1.77 * r, h * 0.884, glass, tag.glass);
    b.panel(x, y + h * 0.5, 0.063, 0.052, h, iron, tag.iron);
    return;
  }
  for (const s of [-1, 1]) {
    b.panel(x + s * r * 0.5, y + h * 0.48, 0.06, r * 0.95, h * 0.941, wood, tag.wood);
    if (b.far) continue;
    for (const j of [0.276, 0.72])
      b.panel(x + s * r * 0.5, y + h * j, 0.071, r * 0.72, h * 0.337, shade(wood, 0.59), tag.wood);
    b.block(x + s * 0.126, y + h * 0.527, 0.102, 0.064, 0.436, 0.059, bronze, tag.gold);
    lantern(b, x + s * (r + 0.526), y + h * 0.78);
  }
}

function clock(b: Build) {
  b.arch(0, 15.74, 0.245, 0.013, 1.697, white, tag.clock, true, 0.74);
  b.arch(0, 15.74, 0.251, 1.697, 0.235, bronze, tag.gold, true, 0.74);
  b.arch(0, 15.74, 0.244, 1.93, 0.134, ivory, tag.marble, true, 0.74);
  if (b.far) return;
  for (let i = 0; i < 12; i++) {
    const t = (i * tau) / 12;
    const at = (r: number): Vec3 => [r * Math.cos(t), 15.74 + 0.74 * r * Math.sin(t), 0.285];
    b.beam(at(1.22), at(1.564), i % 3 ? 0.092 : 0.158, iron, tag.iron);
  }
  b.beam([0.073, 15.613, 0.312], [-0.604, 16.559, 0.312], 0.142, iron, tag.iron);
  b.beam([-0.119, 15.681, 0.315], [1.119, 16.457, 0.315], 0.111, iron, tag.iron);
}

function cupola(b: Build, y: number, base: number, height: number, z: number) {
  const n = b.far ? 12 : 24;
  const span = base * 0.69;
  const at = (t: number) => height * (1 - Math.cos(t * Math.PI * 0.5)) * 0.84;
  const r = (t: number) =>
    base * (0.09 + 0.91 * Math.cos(t * Math.PI * 0.5)) + 0.136 * Math.sin(t * Math.PI * 2);
  const dome = Array.from({ length: 8 }, (_, i): [number, number] => [y + at(i / 7), r(i / 7)]);
  b.lathe(0, z, dome, n, jade, tag.copper);
  b.lathe(
    0,
    z,
    [
      [y - 0.27, base * 1.044],
      [y, base * 1.042],
      [y + 0.17, base],
    ],
    n,
    ivory,
    tag.marble,
  );
  b.lathe(
    0,
    z,
    [
      [y + height * 0.741, span * 0.35],
      [y + height * 0.89, span * 0.31],
      [y + height, 0.052],
    ],
    n,
    bronze,
    tag.gold,
  );
  if (!b.far) {
    for (let i = 0; i < 8; i++) {
      const a = (i * tau) / 8;
      const point = (t: number): Vec3 => [
        r(t) * Math.cos(a),
        y + at(t) + 0.038,
        z + r(t) * Math.sin(a),
      ];
      for (let j = 0; j < 7; j++) b.beam(point(j / 7), point((j + 1) / 7), 0.112, bronze, tag.gold);
    }
  }
  cross(b, y + height, z, 0.952);
}

function campanile(b: Build) {
  b.block(0, 9.66, 0, 7.84, 19.32, 7.84, plaster, tag.plaster);
  for (const y of [1.06, 7.43, 12.87, 18.38, 19.28, 25.142, 25.63]) {
    const w = y > 24 ? 8.714 : 8.244;
    b.block(0, y, 0, w, 0.349, w, white, tag.marble);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    b.facing(a, 3.92 * Math.sin(a), 3.92 * Math.cos(a), () => {
      for (const s of [-1, 1]) {
        b.block(3.5 * s, 12.568, 0.092, 0.684, 25.136, 0.288, ivory, tag.marble);
        portal(b, s * 1.342, 19.66, 1.006, 3.528, false);
      }
      clock(b);
      b.block(0, 19.161, 0.202, 8.52, 0.146, 0.68, stone, tag.stone);
      for (const y of [2.1, 8.52]) portal(b, 0, y, 0.614, 2.58, false);
    });
  }
  for (const side of [-1, 1])
    for (const z of [-1, 1]) {
      b.block(side * 3.46, 22.11, z * 3.46, 0.972, 5.674, 0.972, ivory, tag.marble);
      b.lathe(
        side * 3.86,
        z * 3.86,
        [
          [25.721, 0.48],
          [26.734, 0.27],
          [27.541, 0.018],
        ],
        8,
        white,
        tag.marble,
      );
    }
  b.block(0, 24.69, 0, 7.93, 0.83, 7.93, plaster, tag.plaster);
  b.block(0, 25.355, 0, 8.288, 0.519, 8.288, stone, tag.marble);
  cupola(b, 26.211, 3.473, 5.924, 0);
}

function rosette(b: Build) {
  const y = 7.354,
    ratio = 1.845;
  b.arch(0, y, 0.109, 0.003, 0.754, [0.027, 0.117, 0.158], tag.glass, true, ratio);
  for (const r of [0.132, 0.634, 0.748])
    b.arch(0, y, 0.122, r, 0.064, white, tag.marble, true, ratio);
  for (let i = 0; i < 10; i++) {
    const a = (i * tau) / 10;
    const x = 0.462 * Math.cos(a),
      h = 0.462 * ratio * Math.sin(a);
    b.beam([0, y, 0.145], [x * 1.404, y + h * 1.404, 0.145], 0.039, bronze, tag.gold);
    if (!b.far) b.arch(x, y + h, 0.142, 0.112, 0.021, ivory, tag.marble, true, ratio);
  }
}

function church(b: Build) {
  b.block(0, 4.35, 0, 9.998, 8.7, 8.67, plaster, tag.plaster);
  b.block(0, 5.996, -0.078, 5.52, 12.002, 9.12, ivory, tag.plaster);
  b.block(0, 4.33, 4.379, 10.11, 8.66, 0.28, plaster, tag.plaster);
  b.block(0, 9.221, 4.411, 5.87, 4.844, 0.441, plaster, tag.plaster);
  b.block(0, 8.823, 0, 10.14, 0.279, 9.336, terra, tag.roof);
  for (const s of [-1, 1]) {
    b.quad(
      [s * 3.104, 11.676, s * 4.864],
      [s * 3.104, 11.676, -s * 4.864],
      [0, 14.14, s * 4.864],
      [0, 14.14, -s * 4.864],
      terra,
      tag.roof,
    );
    b.block(s * 2.756, 6.324, 4.672, 0.41, 12.65, 0.37, white, tag.marble);
    b.block(s * 4.798, 4.623, 4.672, 0.402, 9.233, 0.37, white, tag.marble);
    b.quad(
      [2.64 * s, 8.82, 4.55],
      [4.973 * s, 8.82, 4.55],
      [2.64 * s, 11.35, 4.55],
      [2.68 * s, 11.35, 4.55],
      plaster,
      tag.plaster,
    );
    for (const x of [2.735, 4.78]) {
      b.block(x * s, 1.203, 4.79, 0.582, 1.983, 0.37, ivory, tag.marble);
      b.block(x * s, 8.663, 4.84, 0.639, 0.307, 0.33, white, tag.marble);
    }
    b.beam([s * 4.996, 8.894, 4.863], [s * 2.55, 11.33, 4.863], 0.199, white, tag.marble);
    b.facing(s * Math.PI * 0.5, 5 * s, 0, () => {
      for (const x of [-2.634, 0, 2.634]) portal(b, x, 4.384, 0.67, 2.411, false);
    });
  }
  b.quad(
    [-3.02, 11.577, 4.81],
    [3.02, 11.577, 4.81],
    [-0.01, 14.177, 4.81],
    [0.01, 14.177, 4.81],
    ivory,
    tag.marble,
  );
  for (const sign of [-1, 1])
    b.beam([sign * 3.088, 11.588, 4.924], [0, 14.177, 4.924], 0.252, white, tag.marble);
  for (const y of [0.46, 5.674, 8.94, 11.557])
    b.block(0, y, 4.824, y > 9 ? 6.348 : 10.319, 0.218, 0.369, white, tag.marble);
  b.facing(0, 0, 4.646, () => {
    portal(b, 0, 0.181, 1.026, 3.326, true);
    for (const side of [-1, 1]) portal(b, 3.792 * side, 1.75, 0.53, 2.195, false);
    rosette(b);
  });
  b.facing(0, 0, 4.884, () => {
    for (const k of [-1, 1]) {
      b.lathe(
        k * 1.484,
        0.18,
        [
          [0.414, 0.23],
          [0.649, 0.227],
          [0.81, 0.157],
          [4.279, 0.124],
          [4.397, 0.216],
          [4.654, 0.208],
        ],
        10,
        ivory,
        tag.marble,
      );
      b.beam([k * 1.72, 4.64, 0.388], [0, 5.534, 0.388], 0.149, white, tag.marble);
    }
    b.block(0, 4.587, 0.204, 3.454, 0.113, 0.496, ivory, tag.marble);
  });
  cross(b, 14.215, 4.82, 0.659);
  cupola(b, 12.486, 2.21, 4.048, -1.59);
}
export function landmark(b: Build, tower: boolean) {
  if (tower) campanile(b);
  else church(b);
}
