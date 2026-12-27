import type { Color, Vec3 } from "@crystal/geometry";
import { ice, pearl, warm } from "./lamps.ts";
import type { Build } from "./lift.ts";
import { ash, Frame, iron, jade, model, ochre, ore, sea, sides, type Yard } from "./yard.ts";

const enamel: Color = [0.974, 0.823, 0.586, 0.3];
const lettering = {
  F: [
    [0, 0, 0, 10, 6, 10],
    [0, 5.6, 4, 5.6],
  ],
  A: [
    [0, 0, 0, 6, 2.5, 10, 3.5, 10, 6, 6, 6, 0],
    [0, 3.7, 6, 3.7],
  ],
  L: [[0, 10, 0, 0, 6, 0]],
  R: [
    [0, 0, 0, 10, 4.5, 10, 6, 8.5, 6, 6.5, 4.5, 5, 0, 5],
    [2.3, 5, 6, 0],
  ],
  E: [
    [6, 10, 0, 10, 0, 0, 6, 0],
    [0, 5, 4.2, 5],
  ],
  C: [[6, 8, 4, 10, 2, 10, 0, 8, 0, 2, 2, 0, 4, 0, 6, 2]],
  H: [
    [0, 0, 0, 10],
    [6, 0, 6, 10],
    [0, 5, 6, 5],
  ],
  0: [
    [0, 4, 0, 8.5, 1.5, 10, 4.5, 10, 6, 8.5, 6, 6],
    [6, 4.2, 6, 1.5, 4.5, 0, 1.5, 0, 0, 1.5, 0, 2.74],
  ],
  4: [
    [4, 10, 0, 4, 0, 3.5, 6, 3.5],
    [5, 7, 5, 0],
  ],
};
const station = [
  lettering.F,
  lettering.A,
  lettering.L,
  lettering.L,
  lettering.R,
  lettering.E,
  lettering.A,
  lettering.C,
  lettering.H,
];
const number = [lettering[0], lettering[4]];

function stencil(lines: number[][][], x: number, y: number, k: number) {
  const f = new Frame();
  let index = 0;
  for (const [n, glyph] of lines.entries()) {
    const origin = ((lines.length - 1) * 4.7 + 3 - n * 9.4) * k;
    for (const p of glyph) {
      for (let i = 2; i < p.length; i += 2) {
        const depth = x + (index++ % 5) * 0.012;
        const point = (j: number): Vec3 => [depth, y + (p[j + 1] - 5) * k, origin - p[j] * k];
        const a = point(i - 2),
          b = point(i);
        const g = b[1] - a[1],
          h = b[2] - a[2];
        const q = (0.514 * k) / Math.hypot(g, h);
        f.beam(
          [depth, a[1] - g * q, a[2] - h * q],
          [depth, b[1] + g * q, b[2] + h * q],
          0.7,
          k * 1.38,
          enamel,
        );
      }
    }
  }
  return f.finish();
}

export function signs(add: Build) {
  add([217, 615, 10], [12, 42, 252], sea);
  add([-105, 615, 10], [12, 42, 252], sea);
  for (const x of [233, -123]) for (const z of [243, -236]) add([x, 421, z], [8, 78, 62], ash);
}

function name() {
  const f = new Frame();
  f.block([6, 0, 0], [2, 35, 247], iron);
  for (const d of sides) {
    f.block([6, d * 19.4, 0], [5, 4.1, 257], jade);
    f.block([7, d * 17.4, 0], [3.31, 1.26, 246.6], ore);
    f.block([6, 0, d * 124], [5.4, 40, 3.7], ash);
    for (const z of [101, 109, 117])
      f.beam([8, -11, d * (z + 1)], [8, 11, d * (z - 5)], 3.11, 3.62, ochre);
  }
  return f.finish();
}
function plaque() {
  const f = new Frame();
  f.block([4, 0, 0], [1.31, 72, 56], sea);
  f.block([4.62, 29, 0], [1.67, 10, 56.8], ore);
  f.block([4.62, -27, 0], [1.71, 12, 57], jade);
  for (const z of [-13, -5, 3, 11]) f.beam([5.6, -33, z], [5.6, -22, z + 5], 1.22, 4, ochre);
  return f.finish();
}
function plate() {
  const f = new Frame();
  f.block([0, 0, 0], [3.71, 24.2, 62], iron);
  f.block([2, 0, 0], [1.42, 22, 59], sea);
  for (const d of sides)
    for (const z of [17, 23]) {
      f.beam([2.34, -8, d * (z + 3)], [2.34, 8, d * (z - 2)], 2.2, 3.12, ochre);
    }
  return f.finish();
}

export function ledger(yard: Yard) {
  const tags = [];
  for (const d of sides) {
    const x = d === 1 ? 233 : -123;
    for (const z of [243, -236]) {
      tags.push(model(x, 421, z, d === 1 ? 0 : Math.PI));
      yard.lamp([x + d * 56, 446, z + 7], pearl, 143);
      yard.lamp([x - 28 * d, 457, z * 0.537], warm, 162);
    }
    yard.lamp([x + 62 * d, 591, -30], ice, 139);
    yard.lamp([x - 35 * d, 507, 0], pearl, 127);
  }
  const names = [model(217, 615, 10), model(-105, 615, 10, Math.PI)];
  const plates = [model(235, 151, 73), model(-128, 151, 73, Math.PI)];
  // Reflection capture applies emissive gain to an entire instance.
  yard.add(name(), names);
  yard.add(plaque(), tags);
  yard.add(plate(), plates);
  const rows = [
    yard.add(stencil(station, 7.26, 0, 2.31), names, 2108),
    yard.add(stencil(number, 4.91, 2, 3.13), tags, 2108),
    yard.add(stencil(number, 2.95, 0, 1.67), plates, 2108),
  ];
  yard.animate((_time, active, _craft, darkness) => {
    const light = 0.027 + darkness * (0.087 + 0.145 * active);
    if (light === rows[0].instances[0].emissive) return;
    for (const row of rows) {
      for (const item of row.instances) item.emissive = light;
      row.revision++;
    }
  });
}
