import { type Color, surface, type Vec3 } from "@crystal/geometry";
import {
  across,
  amber,
  ash,
  bone,
  type Frame,
  iron,
  jade,
  melt,
  ochre,
  ore,
  rust,
  sea,
  sides,
  slate,
  tau,
} from "./yard.ts";

export const cedar: Color = [0.532, 0.211, 0.077, 0.2];
export const greywood: Color = [0.317, 0.241, 0.171, 0.2];

function icon(f: Frame, x: number, style: number) {
  const y = 6.24,
    z = 4.27;
  const bulb = style === 0 ? melt : amber;
  const pen = (a: number, b: number, c: number, d: number, col: Color = bulb) => {
    f.beam(
      [x, y + a, z + b],
      [x, y + c, z + d],
      col === bone ? 0.19 : 0.159,
      col === bone ? 0.18 : 0.151,
      col,
    );
  };
  if (style === 0) {
    const loop: Vec3[] = [[x, y + 0.87, z]];
    for (let i = 0; i <= 8; i++) {
      const t = (Math.PI * i) / 8;
      loop.push([x, y - 0.21 - Math.sin(t) * 0.55, z + Math.cos(t) * 0.549]);
    }
    f.pipe([...loop, loop[0]], 0.112, bulb, 5);
    pen(-0.21, -0.26, -0.441, 0.014, bone);
  } else if (style === 1) {
    pen(-0.706, -0.59, 0.33, 0.37);
    pen(0.36, 0.32, 0.731, 0.276);
    pen(0.332, 0.321, 0.32, 0.724);
    pen(-0.591, 0.583, 0.732, -0.786, bone);
    pen(0.44, -0.941, 0.846, -0.443, bone);
  } else {
    f.drum([x, y, z], 0.327, 0.157, bulb, 0.327, 9, across);
    for (let j = 0; j < 8; j++) {
      const c = Math.cos((tau * j) / 8),
        s = Math.sin((tau * j) / 8);
      pen(0.472 * c, 0.472 * s, 0.814 * c, 0.814 * s);
    }
  }
}

function board(f: Frame, style: number) {
  const u = style === 2 ? 4.29 : -4.26;
  f.block([u, 5.87, 2.5], [0.24, 3.94, 0.26], ore);
  f.beam([u, 6.41, 2.5], [u, 7.64, 4.33], 0.11, 0.136, ash);
  f.block([u, 7.62, 4.05], [0.258, 0.227, 3.45], iron);
  f.block([u, 6.24, 4.27], [0.33, 2.31, 2.55], style === 1 ? ore : sea, 0.12);
  for (const s of sides) {
    f.block([u, 6.24, 4.27 + s * 1.21], [0.4, 2.41, 0.138], ochre);
    f.block([u, 6.24 + s * 1.08, 4.27], [0.41, 0.139, 2.5], ochre);
    f.block([u, 7.45, 4.27 + s * 0.77], [0.138, 0.69, 0.127], iron);
    icon(f, u + s * 0.193, style);
  }
}

function canvas(f: Frame, style: number) {
  const col: Color = style === 0 ? [0.193, 0.421, 0.393, 0.1] : [0.907, 0.231, 0.049, 0.1];
  const top = (u: number, v: number): Vec3 => [
    (u - 0.5) * 9.43,
    4.17 - 0.71 * v - 0.14 * Math.sin(u * Math.PI) + 0.031 * Math.cos(u * 14 * Math.PI),
    3.57 + v * 2.36,
  ];
  f.add(surface(23, 3, top, col));
  f.add(
    surface(
      23,
      1,
      (u, v) => {
        const [x, y, z] = top(u, 1);
        return [x, y - v * (0.34 + 0.085 * Math.cos(u * 14 * Math.PI)), z + 0.077 * v];
      },
      style === 0 ? [0.86, 0.715, 0.451, 0.1] : col,
    ),
  );
  for (const s of sides) {
    f.beam([s * 4.48, 2.84, 3.18], [s * 4.56, 3.17, 5.77], 0.112, 0.125, ore);
    f.beam([s * 4.57, 4.012, 3.6], [s * 4.57, 3.22, 5.84], 0.161, 0.176, slate);
  }
  f.block([-0.94, 3.15, 5.612], [4.43, 0.174, 0.241], iron);
  f.block([-0.94, 3.027, 5.61], [4.19, 0.091, 0.173], style ? [1, 0.767, 0.393, 0.5] : melt);
  f.block([0, 3.19, 5.77], [9.31, 0.14, 0.158], ash);
}

function joinery(f: Frame, style: number) {
  for (const s of sides) {
    for (const y of [0.54, 1.53, 3.44]) f.block([s * 4.61, y, 0.28], [0.197, 0.174, 5.7], greywood);
    for (const z of [-2.39, 0.27, 2.71]) f.block([s * 4.63, 2.11, z], [0.14, 3.68, 0.182], iron);
    f.block([s * 4.71, 2.36, 0.21], [0.17, 1.36, 1.48], bone);
    for (let i = -1; i <= 1; i++)
      f.block(
        [s * 4.828, 2.36, 0.21 + i * 0.326],
        [0.114, 1.03, 0.128],
        style === 2 ? jade : rust,
        0,
        [-0.42, 0, 0],
      );
  }
  for (const x of [-2.46, 0.37, 2.44]) f.block([x, 3.84, 3.762], [0.104, 0.587, 0.142], ore);
  f.block([0, 4.26, 1.31], [9.82, 0.33, 0.71], iron);
  f.block([0, 4.034, 1.32], [6.33, 0.14, 0.22], style === 1 ? ochre : [0.71, 0.387, 0.123, 0.5]);
  if (style === 1) return;
  for (let i = 0; i < 10; i++)
    f.block([-4.21 + i * 0.64, 1.04, 3.079], [0.61, 0.923, 0.14], i % 4 === 1 ? greywood : cedar);
  f.block([-1.24, 1.56, 3.212], [6.79, 0.163, 0.22], greywood);
  f.block([-1.24, 0.59, 3.221], [6.79, 0.145, 0.23], iron);
  f.block([-1.37, 0.34, 3.86], [6.31, 0.16, 1.51], cedar);
  f.block([-1.37, 0.174, 4.41], [6.22, 0.273, 0.32], ore);
}

export function storefront(f: Frame, style: number) {
  board(f, style);
  joinery(f, style);
  if (style !== 1) canvas(f, style);
}
