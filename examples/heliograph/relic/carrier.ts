import {
  type Color,
  multiply,
  surface,
  transform,
  transformPoint,
  type Vec3,
} from "@crystal/geometry";
import type { Collider } from "../flight/terrain.ts";
import {
  ash,
  bone,
  chalk,
  Frame,
  iron,
  jade,
  model,
  ochre,
  ore,
  rust,
  sea,
  sides,
  slate,
  type Yard,
  yaw,
  zero,
} from "./yard.ts";

type Section = readonly [x: number, width: number, keel: number, rise: number];
interface Wreck {
  at: Vec3;
  angle: number;
  tilt: Vec3;
  sections: readonly Section[];
  hold: readonly [number, number];
  bow: boolean;
}

const stern: Wreck = {
  at: [1061, 41, 211],
  angle: -0.023,
  tilt: [-0.139, 0, -0.035],
  hold: [3, 5],
  bow: false,
  sections: [
    [-119, 15, 30, 3],
    [-112, 27, 39, 2],
    [-82, 35, 44, 0],
    [-26, 37, 46, 0],
    [17, 37, 46, 0],
    [74, 36, 46, 0],
    [96, 35, 39, 1],
    [110, 28, 35, 2],
  ],
};
const fore: Wreck = {
  at: [1328, 32, 220],
  angle: -0.101,
  tilt: [0.274, 0, -0.069],
  hold: [1, 3],
  bow: true,
  sections: [
    [-108, 31, 34, -5],
    [-86, 36, 40, 0],
    [-42, 37, 44, 0],
    [45, 36, 43, 0],
    [66, 33, 40, 2],
    [90, 26, 37, 5],
    [116, 17, 31, 9],
    [137, 8, 21, 13],
    [151, 1, 15, 17],
  ],
};
export const wrecks = [stern, fore];

export function keel(p: Wreck) {
  return multiply(model(...p.at, p.angle), transform(zero, p.tilt));
}
function edge([x, w, h, t]: Section, level: number, s: number): Vec3 {
  const widths = [0.58, 0.88, 0.964, 1, 0.999, 1, 1];
  const y = [-h, -h * 0.755, -h * 0.472, -h * 0.414, t - 6, t - 4, t][level];
  return [x, y, widths[level] * w * s];
}
const paint: Color[] = [iron, ore, rust, sea, chalk, jade];
function skin(f: Frame, p: Wreck) {
  const profile = p.sections;
  const last = profile.length - 1;
  for (const side of sides) {
    for (const [i, color] of paint.entries()) {
      f.add(
        surface(
          last,
          1,
          (u, v) => {
            const k = Math.round(last * (side === 1 ? u : 1 - u));
            return edge(profile[k], i + v, side);
          },
          color,
        ),
      );
    }
  }
  f.add(surface(last, 1, (u, v) => edge(profile[Math.round(last * u)], 0, v * 2 - 1), ash));
  const cap = p.bow ? last : 0;
  f.add(
    surface(
      1,
      6,
      (u, v) => edge(profile[cap], Math.round(v * 6), (p.bow ? -1 : 1) * (u * 2 - 1)),
      sea,
    ),
  );
  for (let j = 0; j < last; j++) {
    if (j >= p.hold[0] && j < p.hold[1]) continue;
    f.add(surface(1, 1, (u, v) => edge(profile[j + u], 6, 1 - v * 2), ash));
  }
}
function boarding(f: Frame, p: Wreck) {
  const x = p.sections[p.hold[0]][0],
    end = p.sections[p.hold[1]][0];
  const w = end - x;
  f.block([(x + end) / 2, -19, 0], [w + 3, 5, 71], iron);
  for (const d of sides) {
    f.block([(x + end) / 2, -7, d * 31], [w + 1, 15, 10.5], ore);
    f.block([(x + end) / 2, 0.49, d * 31], [w + 2, 1.31, 11.5], ash);
    f.block([(x + end) / 2, 1, d * 26], [w + 4, 3.12, 2.47], rust);
    const u = d < 0 ? x : end;
    f.block([u, -7, 0], [3.34, 22.52, 69], iron);
    f.block([u, 3.71, 0], [4.2, 2.25, 70], ochre);
    for (let i = 0; i < 8; i++) {
      const h = x + (i * w) / 8;
      f.block([h, -6, d * 25], [2.62, 18.11, 4.13], rust);
    }
  }
  for (let j = 1; j < p.sections.length; j++) {
    const [a, w0, , y0] = p.sections[j - 1],
      [b, w1, , y1] = p.sections[j];
    for (const d of sides) {
      const A: Vec3 = [a, y0, w0 * d],
        B: Vec3 = [b, y1, w1 * d];
      f.beam(A, B, 2.51, 4.37, ore);
      f.beam([a + 0.1, y0 + 2, w0 * d], [b - 0.1, y1 + 2, w1 * d], 2.7, 1.38, bone);
    }
  }
}

type Add = (at: Vec3, size: Vec3, color: Color) => void;
function citadel(add: Add) {
  add([-61, 10, 0], [49, 22, 49], bone);
  add([-61, 23, 0], [54, 6, 54], slate);
  add([-56, 34, 0], [33, 20, 41], chalk);
  add([-51, 45, 0], [28, 8, 63], sea);
  add([-51, 50, 0], [32, 3, 65], bone);
  add([-81, 27, 14], [11, 22, 15], ore);
}
function forecastle(add: Add) {
  add([95, 9, 0], [34, 9, 35], jade);
  add([91, 14, 0], [41, 2, 38], bone);
  add([83, 18, 0], [17, 8, 34], rust);
}
function hull(f: Frame, p: Wreck) {
  skin(f, p);
  boarding(f, p);
  const build = p.bow ? forecastle : citadel;
  build((at, size, color) => f.block(at, size, color));
}
export function carrier(yard: Yard) {
  for (const p of wrecks) {
    const f = new Frame();
    hull(f, p);
    yard.add(f.finish(), [keel(p)], 2109);
  }
}

export function onboard(p: Wreck, hulls: Collider[]) {
  const body = keel(p);
  const m = transform(zero, p.tilt);
  return (at: Vec3, [w, h, d]: Vec3) => {
    const span = (i: number) =>
      Math.abs(m[i]) * w + Math.abs(m[i + 4]) * h + Math.abs(m[i + 8]) * d;
    hulls.push({
      center: transformPoint(body, at),
      size: [span(0), span(1), span(2)],
      yaw: yaw + p.angle,
    });
  };
}
export function carrierHulls(hulls: Collider[]) {
  for (const p of wrecks) {
    const add = onboard(p, hulls);
    for (let i = 1; i < p.sections.length; i++) {
      const [a, w0, h0, y0] = p.sections[i - 1],
        [b, w1, h1, y1] = p.sections[i];
      const h = Math.max(h0, h1);
      const deck = Math.max(y0, y1) + 2;
      const width = (w0 + w1) * 0.5;
      const open = i > p.hold[0] && i <= p.hold[1];
      const top = open ? -16 : deck;
      for (const d of sides) {
        add([(a + b) * 0.5, (top - h) / 2, d * width * 0.5], [b - a, top + h, width]);
        if (open) add([(a + b) * 0.5, -7, d * 31], [b - a, 21, 12]);
      }
    }
    const build = p.bow ? forecastle : citadel;
    build(add);
  }
}
