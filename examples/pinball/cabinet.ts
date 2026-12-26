import {
  box,
  cylinder,
  lathe,
  type MeshData,
  type MeshPart,
  merge,
  roundedBox,
  sphere,
  torus,
  transform,
  tube,
  type Vec2,
  type Vec3,
} from "@crystal/geometry";
import type { Batch, Renderer } from "@crystal/renderer";
import { batLength, center, drums, pivotX, pivotY, rails, sides, sling } from "./table.ts";

const flat: Vec3 = [Math.PI / 2, 0, 0];
const metal: Vec3 = [0.85, 0.93, 1];
export const brass: Vec3 = [1, 0.53, 0.105];
const black: Vec3 = [0.012, 0.014, 0.026];
export const vermilion: Vec3 = [0.78, 0.028, 0.015];
const blue: Vec3 = [0.009, 0.064, 0.113];
const ivory: Vec3 = [0.94, 0.74, 0.42];
const turquoise: Vec3 = [0.014, 0.39, 0.36];
const tau = 2 * Math.PI;

function fittings() {
  const enamel: MeshPart[] = [],
    chrome: MeshPart[] = [],
    bulbs: MeshPart[] = [],
    timber: MeshPart[] = [];
  function put(
    mesh: MeshData,
    p: Vec3,
    color: Vec3,
    rot: Vec3 = [0, 0, 0],
    scale: number | Vec3 = 1,
  ) {
    const bin = color === metal || color === brass ? chrome : enamel;
    bin.push({ mesh, model: transform(p, rot, scale), color });
  }
  function slab(at: Vec3, size: Vec3, color: Vec3, r = 0.055) {
    put(roundedBox(size, r, 2), at, color);
  }
  function disc(at: Vec3, r: number, h: number, color: Vec3, edges = 32) {
    put(cylinder(r, r, h, edges), at, color, flat);
  }
  function rim(at: Vec3, r: number, d: number, color: Vec3) {
    put(torus(r, d, 40, 8), at, color, flat);
  }
  const bulb = sphere(1, 9, 5);
  function lamp(at: Vec3, r: number, color: Vec3) {
    bulbs.push({ mesh: bulb, model: transform(at, undefined, r), color });
  }
  function rail(points: Vec2[], z: number, r: number, color: Vec3) {
    put(
      tube(
        points.map(([x, y]) => [x, y, z]),
        r,
        9,
      ),
      [0, 0, 0],
      color,
    );
  }
  return { enamel, chrome, bulbs, timber, put, slab, disc, rim, lamp, rail };
}

type Bench = ReturnType<typeof fittings>;

function frame({ timber, slab, disc, lamp }: Bench) {
  timber.push({
    mesh: roundedBox([13.2, 20.25, 1.14], 0.23, 3, [0.205, 0.031, 0.015]),
    model: transform([0, 0, -0.59]),
  });
  slab([0, 0, -0.24], [13.03, 20.09, 0.45], brass, 0.165);
  for (const side of sides) {
    slab([side * 6.25, 0, 0.12], [0.53, 19.97, 0.64], vermilion, 0.14);
    slab([side * 6.39, 0, 0.403], [0.065, 19.66, 0.082], brass, 0.03);
    slab([side * 6.024, 0, 0.4], [0.094, 19.66, 0.118], metal, 0.04);
    slab([0, side * 9.76, 0.105], [12.92, 0.52, 0.61], vermilion, 0.13);
    slab([0, side * 9.9, 0.39], [12.53, 0.063, 0.078], brass, 0.025);
    for (let i = -10; i <= 10; i++) {
      const x = side * 6.193,
        y = i * 0.951;
      disc([x, y, 0.45], 0.116, 0.066, brass, 12);
      lamp([x, y, 0.49], 0.071, i % 4 === 0 ? [0.95, 0.06, 0.015] : [1, 0.44, 0.065]);
    }
    for (const end of sides) {
      const x = side * 6.23,
        y = end * 9.72;
      slab([x, y, 0.42], [0.66, 0.66, 0.17], metal, 0.08);
      disc([x, y, 0.51], 0.17, 0.08, brass, 8);
      slab([x, y, 0.55], [0.2, 0.043, 0.034], black, 0.014);
    }
  }
  slab([0, -10.12, -0.72], [10.84, 0.16, 0.22], brass);
  for (const s of sides) {
    slab([s * 6.03, -10.03, -0.58], [0.75, 0.31, 0.94], metal, 0.13);
    slab([s * 5.96, -3, -0.53], [1.93, 0.85, 0.75], black, 0.19);
    slab([s * 6.98, -3, -0.53], [0.34, 0.64, 0.62], vermilion, 0.15);
  }
}

function railsAndPosts({ rail, disc, rim }: Bench) {
  for (const points of rails) {
    rail(points, 0.13, 0.108, black);
    rail(points, 0.27, 0.093, metal);
    rail(points, 0.45, 0.054, brass);
    for (const [x, y] of points) {
      disc([x, y, 0.22], 0.124, 0.45, metal, 12);
      disc([x, y, 0.472], 0.139, 0.052, brass, 10);
    }
  }
  for (const side of sides) {
    const [a, b, c] = sling(side);
    for (const z of [0.16, 0.37]) rail([a, b, c, a], z, 0.066, metal);
    rail([a, b], 0.26, 0.106, vermilion);
    for (const [x, y] of [a, b, c]) {
      disc([x, y, 0.28], 0.183, 0.52, blue);
      rim([x, y, 0.44], 0.162, 0.045, brass);
      disc([x, y, 0.562], 0.143, 0.061, metal, 8);
    }
    const x = pivotX(side);
    disc([x, pivotY, 0.11], 0.38, 0.19, black);
    rim([x, pivotY, 0.18], 0.329, 0.048, brass);
  }
}

function drum(b: Bench, x: number, y: number, index: number) {
  const color = index === 2 ? turquoise : vermilion;
  b.disc([x, y, 0.11], 1.06, 0.18, black);
  b.rim([x, y, 0.18], 1, 0.074, metal);
  b.put(
    lathe(
      [
        [0.88, 0],
        [0.96, 0.12],
        [0.96, 0.34],
        [0.89, 0.43],
      ],
      36,
    ),
    [x, y, 0.19],
    color,
    flat,
  );
  b.rim([x, y, 0.58], 0.954, 0.096, brass);
  b.disc([x, y, 0.637], 0.953, 0.098, ivory);
  b.rim([x, y, 0.691], 0.773, 0.035, black);
  b.disc([x, y, 0.695], 0.743, 0.055, color);
  b.rim([x, y, 0.73], 0.671, 0.02, brass);
  for (let i = 0; i < 16; i++) {
    const a = (i * tau) / 16;
    b.lamp([x + 0.864 * Math.cos(a), y + 0.864 * Math.sin(a), 0.7], 0.045, [1, 0.74, 0.21]);
  }
  for (let i = 0; i < 5; i++) {
    const a = (i * tau) / 5 + Math.PI / 2;
    const point: Vec3 = [x + 0.32 * Math.cos(a), y + 0.32 * Math.sin(a), 0.729];
    b.put(sphere(1, 12, 6), point, ivory, [0, 0, a], [0.238, 0.168, 0.071]);
  }
  b.disc([x, y, 0.776], 0.121, 0.048, brass);
}

function lanterns(b: Bench) {
  for (const side of sides)
    for (let i = 0; i < 3; i++) {
      const x = center + side * 4.75,
        y = 1.96 - i * 1.22;
      b.disc([x, y, 0.114], 0.495, 0.205, black);
      b.rim([x, y, 0.204], 0.426, 0.068, metal);
      b.put(sphere(1, 20, 12), [x, y, 0.286], vermilion, undefined, [0.397, 0.469, 0.406]);
      for (let j = -2; j <= 2; j++) {
        const r = Math.sqrt(1 - (j * 0.3) ** 2) * 0.402;
        b.put(torus(r, 0.012, 20, 5), [x, y + j * 0.14, 0.287], brass);
      }
      for (const end of sides)
        b.put(cylinder(0.23, 0.23, 0.11, 14), [x, y + end * 0.437, 0.293], black);
    }
}

function arch({ disc, rim, lamp, slab, rail }: Bench) {
  for (let i = -1; i <= 1; i++) {
    const x = center + i * 1.95;
    disc([x, 8.05, 0.013], 0.47, 0.023, black);
    rim([x, 8.05, 0.053], 0.425, 0.035, brass);
    for (const end of sides) {
      const p = x + end * 0.74;
      disc([p, 8.31, 0.486], 0.098, 0.972, vermilion);
      disc([p, 8.31, 0.08], 0.143, 0.15, black);
      disc([p, 8.31, 0.87], 0.161, 0.084, brass);
    }
  }
  slab([center, 8.45, 0.99], [6.29, 0.5, 0.26], vermilion, 0.084);
  rail(
    [
      [center - 3.46, 8.88],
      [center - 2.17, 8.74],
      [center + 2.17, 8.74],
      [center + 3.46, 8.88],
    ],
    1.015,
    0.138,
    black,
  );
  for (const side of sides) {
    disc([center + side * 3.13, 8.47, 1.142], 0.127, 0.076, brass, 8);
    rail(
      [
        [center + 3.41 * side, 8.98],
        [center + 2.17 * side, 8.84],
        [center, 8.84],
      ],
      1.111,
      0.039,
      brass,
    );
  }
  for (let j = -6; j <= 6; j++) lamp([center + j * 0.47, 8.47, 1.141], 0.084, [1, 0.51, 0.115]);
}

function plunger(b: Bench) {
  b.slab([5.3, -8.05, 0.036], [0.83, 2.8, 0.09], blue, 0.04);
  for (const side of sides)
    b.rail(
      [
        [5.3 + side * 0.404, -9.37],
        [5.3 + side * 0.404, -6.7],
      ],
      0.194,
      0.048,
      metal,
    );
  b.put(cylinder(0.28, 0.28, 0.58, 22), [5.3, -10.2, -0.31], metal);
  b.put(cylinder(0.45, 0.45, 0.37, 22), [5.3, -10.56, -0.31], vermilion);
  b.put(torus(0.395, 0.067, 22, 6), [5.3, -10.72, -0.31], brass);
  b.slab([center, -8.99, 0.146], [4.53, 0.85, 0.31], brass, 0.147);
  b.slab([center, -8.99, 0.285], [4.25, 0.711, 0.162], black, 0.073);
}

export function cabinet(renderer: Renderer) {
  const b = fittings();
  frame(b);
  railsAndPosts(b);
  for (const [i, [x, y]] of drums.entries()) drum(b, x, y, i);
  lanterns(b);
  arch(b);
  plunger(b);
  const batches: Batch[] = [];
  function solid(
    parts: MeshPart[],
    surface: Batch["surface"],
    roughness: number,
    metallic = 0,
    emissive = 0,
  ) {
    batches.push({
      mesh: renderer.createMesh(merge(parts)),
      surface: surface ?? "solid",
      revision: 0,
      instances: [{ model: transform(), roughness, metallic, emissive }],
    });
  }
  solid(b.timber, "wood", 0.56);
  solid(b.enamel, "solid", 0.33);
  solid(b.chrome, "custom", 0.165, 0.96);
  solid(b.bulbs, "solid", 0.2, 0, 2.9);
  return batches;
}

export function batMesh() {
  const parts: MeshPart[] = [];
  for (const [w, z, h, color] of [
    [0.518, -0.12, 0.328, vermilion],
    [0.435, 0.071, 0.132, ivory],
    [0.121, 0.14, 0.027, vermilion],
  ] as const) {
    const y = batLength / 2;
    const bar = box([w, batLength, h], color);
    const cap = cylinder(w / 2, w / 2, h, 18, color);
    parts.push({ mesh: bar, model: transform([0, 0, z]) });
    for (const sign of sides) parts.push({ mesh: cap, model: transform([0, y * sign, z], flat) });
  }
  return merge(parts);
}

export function spring(): MeshData {
  const turns = 12,
    steps = turns * 14;
  const points: Vec3[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = (tau * i * turns) / steps;
    points.push([0.243 * Math.sin(a), i / steps, 0.243 * Math.cos(a)]);
  }
  return tube(points, 0.039, 7);
}
