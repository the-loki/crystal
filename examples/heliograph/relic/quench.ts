import { surface, type Vec3 } from "@crystal/geometry";
import type { Collider } from "../flight/terrain.ts";
import {
  ash,
  bone,
  cement,
  chalk,
  Frame,
  ramp,
  slate,
  tau,
  world,
  type Yard,
  yaw,
} from "./yard.ts";

export const stacks = [
  { x: 257, z: 704, deck: 470, r: 136, gap: 42, h: 348, breach: false },
  { x: 462, z: 330, deck: 304, r: 103, gap: 34, h: 277, breach: true },
];
export type Stack = (typeof stacks)[number];
function radius(p: Stack, t: number) {
  return p.r * (0.614 + 0.378 * ((t - 0.681) / 0.681) ** 2 + 0.069 * t ** 14);
}
export function rim(p: Stack, a: number) {
  if (!p.breach) return 1;
  const spread = Math.abs(2 * Math.sin((a + Math.PI / 4) * 0.5));
  const sweep = Math.sin(a + Math.PI / 4);
  const cut = ramp(spread, 0.42 - sweep * 0.069, 0.818 + sweep * 0.023);
  const fracture =
    -0.092 * Math.cos(a * 7) +
    0.06 * Math.sin(19 * a) +
    0.031 * Math.sin(44 * a) +
    0.017 * Math.sin(79 * a);
  return 0.371 + 0.629 * cut + fracture * (1 - ramp(spread, 0.63, 1.06));
}
export function point(p: Stack, a: number, t: number, d = 0): Vec3 {
  const r = radius(p, t) + d;
  return [p.x + r * Math.cos(a), p.deck + p.gap + t * p.h, p.z + r * Math.sin(a)];
}
function wall(f: Frame, p: Stack) {
  for (const face of [-1, 1]) {
    const mesh = surface(
      112,
      15,
      (u, v) => {
        const a = -tau * u * face;
        return point(p, a, v * rim(p, a), face === 1 ? 0 : -3.57);
      },
      face === 1 ? bone : slate,
      (u, v) => {
        const a = -tau * u * face,
          t = v * rim(p, a);
        const slope = (radius(p, t + 0.001) - radius(p, t - 0.001)) / (0.002 * p.h);
        return [Math.cos(a) * face, -slope * face, Math.sin(a) * face];
      },
    );
    for (let i = 0; i < mesh.vertices.length; i += 12) {
      mesh.vertices[i + 6] *= p.r * tau * 0.71 * face;
      mesh.vertices[i + 7] = (mesh.vertices[i + 1] - p.deck - p.gap) / p.h;
    }
    f.add(mesh);
  }
  f.add(surface(112, 1, (u, v) => point(p, tau * u, rim(p, tau * u), (v - 1) * 3.57), chalk));
}
function shellHulls(p: Stack, hulls: Collider[]) {
  const count = 24;
  const rings = [0, 0.166, 0.397, 0.66, 0.902, 1];
  for (let i = 0; i < count; i++) {
    const a = ((i + 0.5) * tau) / count;
    const top = rim(p, a);
    for (let j = 0; j < rings.length - 1; j++) {
      const t = rings[j],
        e = Math.min(rings[j + 1], top);
      if (e <= t) break;
      const r = radius(p, t),
        s = radius(p, e);
      const mid = (r + s) / 2 - 1.61;
      const h = (e - t) * p.h;
      const y = p.deck + p.gap + t * p.h;
      hulls.push({
        center: world(p.x + mid * Math.cos(a), y + h / 2, p.z + mid * Math.sin(a)),
        size: [Math.max(r, s) * 2 * Math.tan(Math.PI / count), h, Math.abs(r - s) + 5.73],
        yaw: yaw - a - Math.PI / 2,
      });
    }
    const r = p.r;
    hulls.push({
      center: world(p.x + r * Math.cos(a), p.deck + p.gap * 0.5, p.z + r * Math.sin(a)),
      size: [(r * tau) / count, p.gap, 12],
      yaw: yaw - a - Math.PI / 2,
    });
  }
}
export function coolerHulls(hulls: Collider[]) {
  for (const p of stacks) {
    shellHulls(p, hulls);
    hulls.push({ center: world(p.x, p.deck + 13, p.z), size: [p.r * 0.336, 26, p.r * 0.336], yaw });
    for (let j = -2; j <= 2; j++) {
      const z = p.r * 0.32 * j;
      hulls.push({
        center: world(p.x, p.deck + 9, p.z + z),
        size: [2 * Math.sqrt((p.r * 0.81) ** 2 - z * z), 18, p.r * 0.32],
        yaw,
      });
    }
    const r = p.r * 1.06;
    for (let j = -4; j <= 4; j++) {
      const z = (2 * j * r) / 9;
      hulls.push({
        center: world(p.x, p.deck - 159, p.z + z),
        size: [2 * Math.sqrt(r * r - z * z), 318, (r * 2) / 9],
        yaw,
      });
    }
  }
}
function foundation(f: Frame, p: Stack) {
  f.drum([p.x, p.deck - 159, p.z], p.r * 1.023, 318, cement, p.r * 1.046, 48);
  f.drum([p.x, p.deck - 5, p.z], p.r * 1.09, 10, slate, p.r * 1.091, 48);
  const count = 22;
  const leg = (a: number): Vec3 => [
    p.x + 1.02 * p.r * Math.cos(a),
    p.deck - 3,
    p.z + 1.02 * p.r * Math.sin(a),
  ];
  for (let i = 0; i < count; i++) {
    const a = (i * tau) / count,
      b = ((i + 1) * tau) / count;
    const at = point(p, (a + b) * 0.5, 0.023);
    f.beam(leg(a), at, 4.6, 4.6, bone);
    f.beam(leg(b), at, 4.6, 4.6, ash);
  }
}
export function quench(yard: Yard) {
  const faces = new Frame(),
    feet = new Frame();
  for (const p of stacks) {
    wall(faces, p);
    foundation(feet, p);
  }
  yard.add(faces.finish(), undefined, 2104);
  yard.add(feet.finish());
}
