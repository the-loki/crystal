import type { Plant } from "@crystal/flora";
import type { Vec3 } from "@crystal/renderer";
import { road } from "../road.ts";
import { type Build, bronze, iron, ivory, shade, stone, tag, tau, white, wood } from "./build.ts";
import { lantern } from "./facade.ts";
import { terrace, terracePoint } from "./terrain.ts";

const water: Vec3 = [0.069, 0.451, 0.496];

function jets(b: Build, y: number) {
  for (let i = 0; i < 8; i++) {
    const a = (tau * i) / 8;
    const point = (t: number): Vec3 => {
      const r = 0.824 + t * 0.892;
      return [r * Math.cos(a), y + 2.186 + t * 0.643 - t * t * 2.287, r * Math.sin(a)];
    };
    for (let j = 0; j < 9; j++)
      b.beam(point(j / 9), point((j + 1) / 9), 0.061, [0.48, 0.841, 0.886], tag.water);
    const [x, , z] = point(1);
    b.lathe(
      x,
      z,
      [
        [y + 0.593, 0.365],
        [y + 0.62, 0.285],
        [y + 0.593, 0.19],
        [y + 0.714, 0.078],
        [y + 0.654, 0],
      ],
      8,
      white,
      tag.water,
    );
  }
}

function fontana(b: Build, y: number) {
  b.lathe(
    0,
    0,
    [
      [y - 0.23, 2.71],
      [y + 0.14, 2.71],
      [y + 0.14, 2.52],
      [y + 0.252, 2.52],
      [y + 0.252, 2.3],
    ],
    24,
    stone,
    tag.stone,
  );
  b.lathe(
    0,
    0,
    [
      [y + 0.206, 2.314],
      [y + 0.27, 2.36],
      [y + 0.56, 2.246],
      [y + 0.635, 2.38],
      [y + 0.731, 2.38],
      [y + 0.731, 2.063],
      [y + 0.55, 2.063],
    ],
    24,
    ivory,
    tag.marble,
  );
  b.lathe(
    0,
    0,
    [
      [y + 0.599, 2.08],
      [y + 0.599, 0.325],
    ],
    24,
    water,
    tag.water,
  );
  b.lathe(
    0,
    0,
    [
      [y + 0.516, 0.692],
      [y + 0.817, 0.695],
      [y + 1.122, 0.423],
      [y + 1.371, 0.376],
      [y + 1.925, 0.593],
      [y + 2.184, 0.948],
      [y + 2.238, 0.948],
      [y + 2.238, 0.161],
    ],
    12,
    white,
    tag.marble,
  );
  b.lathe(
    0,
    0,
    [
      [y + 0.826, 0.665],
      [y + 0.915, 0.665],
      [y + 1.063, 0.424],
      [y + 1.235, 0.46],
      [y + 1.493, 0.354],
      [y + 1.69, 0.518],
    ],
    12,
    bronze,
    tag.gold,
  );
  b.lathe(
    0,
    0,
    [
      [y + 2.182, 0.353],
      [y + 2.35, 0.282],
      [y + 2.673, 0.148],
      [y + 2.88, 0.33],
      [y + 3.05, 0.35],
      [y + 3.3, 0.091],
      [y + 3.3, 0],
    ],
    12,
    bronze,
    tag.gold,
  );
  jets(b, y);
}

function bench(b: Build, y: number) {
  for (let i = 0; i < 4; i++) {
    b.block(0, y + 0.478, -0.243 + i * 0.16, 2.281, 0.067, 0.136, shade(wood, 1.58), tag.wood);
    if (i < 3)
      b.block(
        0,
        y + 0.684 + i * 0.153,
        -0.307 - i * 0.024,
        2.281,
        0.128,
        0.06,
        shade(wood, 1.35),
        tag.wood,
      );
  }
  for (const sign of [-1, 1]) {
    const x = sign * 0.916;
    b.beam([x, y - 0.145, -0.222], [x, y + 1.051, -0.399], 0.089, iron, tag.iron);
    b.beam([x, y - 0.145, 0.251], [x, y + 0.718, 0.18], 0.082, iron, tag.iron);
    b.block(x, y + 0.71, -0.081, 0.108, 0.073, 0.588, iron, tag.iron);
    b.block(x, y + 0.421, -0.01, 0.11, 0.089, 0.528, iron, tag.iron);
  }
}

function lamp(b: Build, y: number) {
  b.lathe(
    0,
    0,
    [
      [y - 0.22, 0.247],
      [y + 0.31, 0.247],
      [y + 0.555, 0.153],
      [y + 1.04, 0.133],
      [y + 1.32, 0.075],
      [y + 3.782, 0.049],
    ],
    8,
    iron,
    tag.iron,
  );
  b.lathe(
    0,
    0,
    [
      [y + 3.604, 0.114],
      [y + 3.684, 0.119],
      [y + 3.785, 0.13],
      [y + 3.94, 0],
    ],
    8,
    bronze,
    tag.gold,
  );
  lantern(b, 0, y + 3.656);
}

const palms = [958, 1004, 1012, 1018];
const gardenWalls = [
  [954, 984],
  [996, 1020],
];

function raisedBed(b: Build, y: number) {
  b.lathe(
    0,
    0,
    [
      [y - 0.12, 0.822],
      [y + 0.263, 0.826],
      [y + 0.263, 0.869],
      [y + 0.371, 0.87],
      [y + 0.371, 0.726],
      [y + 0.281, 0.726],
    ],
    12,
    ivory,
    tag.marble,
  );
  b.lathe(
    0,
    0,
    [
      [y + 0.294, 0.729],
      [y + 0.294, 0],
    ],
    12,
    wood,
    tag.stone,
  );
}

function gardenWall(b: Build) {
  const point = (d: number, lane: number, lift: number): Vec3 => {
    const [x, , z] = terracePoint(d, lane);
    return [x, terrace(d, 24.35) + lift, z];
  };
  for (const [from, end] of gardenWalls) {
    for (let d = from; d < end; d += 2) {
      b.quad(
        point(d, 24.334, 6.993),
        point(d + 2, 24.334, 6.993),
        point(d, 23.938, 7.26),
        point(d + 2, 23.938, 7.26),
        stone,
        tag.stone,
      );
      b.quad(
        point(d, 23.938, 7.26),
        point(d + 2, 23.938, 7.26),
        point(d, 23.938, 7.583),
        point(d + 2, 23.938, 7.583),
        ivory,
        tag.marble,
      );
      b.quad(
        point(d, 23.938, 7.583),
        point(d + 2, 23.938, 7.583),
        point(d, 24.738, 7.583),
        point(d + 2, 24.738, 7.583),
        ivory,
        tag.marble,
      );
    }
  }
}

export function garden(plants: Plant[]) {
  for (const d of palms) {
    const [x, y, z] = terracePoint(d, 20, 0.381);
    plants.push({ kind: "palm", position: [x, y, z], height: 5.51 + 0.71 * Math.sin(d) });
    for (let i = 0; i < 9; i++) {
      const a = (tau * i) / 9;
      plants.push({
        kind: i % 2 ? "lavender" : "shrub",
        position: [x + 0.486 * Math.cos(a), y, z + 0.486 * Math.sin(a)],
        height: 0.49 + 0.161 * Math.cos(a + d),
      });
    }
  }
  for (const [from, end] of gardenWalls) {
    for (let d = from + 0.5; d < end; d += 0.628) {
      const [x, , z] = terracePoint(d, 23.895);
      const y = terrace(d, 24.35) + 7.608;
      const yaw = road(d).yaw - Math.PI / 2;
      const height = 2.29 + 0.76 * Math.sin(d * 1.12) + 0.852 * Math.cos(d * 7.281);
      plants.push({ kind: "ivy", position: [x, y, z], yaw, height });
      const [px, , pz] = terracePoint(d, 24.322);
      plants.push({
        kind: "shrub",
        position: [px, y - 0.073, pz],
        height: 0.937 + 0.264 * Math.cos(2 * d),
      });
    }
  }
}

export function piazza(b: Build) {
  const mount = (d: number, lane: number, build: (b: Build, y: number) => void) => {
    const [x, y, z] = terracePoint(d, lane, 0.112);
    b.facing(road(d).yaw - Math.PI * 0.5, x, z, () => build(b, y));
  };
  gardenWall(b);
  for (const d of palms) mount(d, 20, raisedBed);
  mount(1007.7, 17.794, fontana);
  for (const d of [960, 980, 1001, 1014]) mount(d, 21.31, bench);
  for (const d of [961.8, 982.6, 997.4, 1015.87]) mount(d, 14.23, lamp);
}
