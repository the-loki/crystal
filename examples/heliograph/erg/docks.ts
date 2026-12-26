import type { Vec3 } from "@crystal/geometry";
import type { Collider } from "../flight/terrain.ts";
import { sign } from "../quarry/sign.ts";
import { Frame, iron, ivory, tau, windowpane } from "../solar/frame.ts";
import {
  bronze,
  carbon,
  ember,
  ice,
  linen,
  mount,
  saffron,
  sides,
  teal,
  world,
  type Yard,
} from "./yard.ts";

function perch() {
  const d = new Frame();
  d.hull(
    [
      [-125, 0, 0, 14, 22],
      [-15, 0, 0, 9, 13],
      [16, 0, 0, 6.7, 10],
      [28, 0, 0, 13, 18],
    ],
    teal,
  );
  d.hull(
    [
      [-125, 0, 0, 23, 29],
      [-59, 0, 0, 16, 22],
      [-45, 0, 0, 16, 19],
    ],
    carbon,
  );
  d.drum([0, 23.611, 0], 17, 6.777, bronze, 18, 16);
  d.drum([0, 28.84, 0], 16, 4.25, windowpane, 16.863, 16);
  d.drum([0, 32.142, 0], 19.083, 3.11, carbon, 23.747, 24);
  d.drum([0, 35.71, 0], 24.547, 4.3, teal, 23.113, 24);
  for (let i = 0; i < 16; i++) {
    const a = (tau * i) / 16,
      x = Math.sin(a),
      z = Math.cos(a);
    d.block([22.83 * x, 37.286, 22.83 * z], [4.18, 1.101, 1.41], ice, 0, [0, a, 0]);
    if (i % 2 === 0) d.beam([14 * x, 27, 14 * z], [23.2 * x, 35.87, 23.2 * z], 2.118, 2.237, linen);
  }
  for (const s of sides) {
    d.beam([0, -61, s * 18], [0, 15, s * 12], 6.27, 5.8, ivory);
    d.beam([0, -14, s * 12.61], [0, 32, s * 19.573], 3.831, 4.141, carbon);
  }
  return d.finish();
}
function gallery() {
  const d = new Frame();
  for (const s of sides) {
    d.hull(
      [
        [-45, 0, 15 * s, 3.12, 4.7],
        [-17, 0, 14 * s, 4.62, 3.267],
        [-9, 0, 14 * s, 4.38, 3.18],
      ],
      bronze,
    );
    d.drum([0, 9, s * 14.83], 2.965, 25, teal, 1.11, 8);
    d.drum([0, 14.08, s * 15.87], 2.241, 1.866, ice, 1.996, 10);
    for (let j = 0; j < 5; j++)
      d.block([0, -18 + j * 4.391, s * 16.451], [7.719, 1.427, 2.543], carbon, 0, [s * 0.42, 0, 0]);
    d.block([s * 18.891, 37.86, 0], [1.998, 0.066, 19.544], saffron);
    d.block([0, 37.86, 8.919 * s], [27.786, 0.079, 1.121], linen);
  }
  return d.finish();
}

function arch(s: number, t: number, u: number): Vec3 {
  return [
    s * (124 + 235 * t) + u * 0.326,
    16 + 18 * t - 26 * Math.sin(t * Math.PI),
    166 - 98 * t + u * 0.92 * s,
  ];
}
function duct(s: number, d: Frame) {
  for (const u of [-3, 3]) {
    const span = Array.from({ length: 18 }, (_, i) => arch(s, i / 17, u));
    d.pipe(span, 2.24, carbon, 8);
    d.pipe(
      span.map(([x, y, z]): Vec3 => [x, y + 3.13, z]),
      0.768,
      bronze,
      6,
    );
  }
  for (let i = 0; i < 18; i++) {
    const t = i / 17;
    d.beam(arch(s, t, -6), arch(s, t, 6), 2.13, 4.924, teal);
    const [x, y, z] = arch(s, t, s * -4.872);
    d.drum([x, y, z], 1.161, 1.311, i % 3 ? iron : ice, 1.352, 7);
  }
  const [x, y, z] = arch(s, 8 / 17, 0);
  d.hull(
    [
      [-118, x, z, 14.17, 16.414],
      [-31, x, z, 8.47, 9.11],
      [y, x, z, 7.531, 7.331],
    ],
    teal,
  );
  d.drum([x, y, z], 9.191, 4.7, carbon, 9.693, 12);
  d.drum([x, y + 2.834, z], 9.73, 1.081, ember, 9.83, 12);
  d.block([x, y + 6.33, z], [19.43, 6.7, 17.111], iron, 1.121);
  d.add(sign(s < 0 ? "A1" : "A2", 3.6, ivory), [x, y + 6.387, z - 8.771], [0, Math.PI, 0]);
}
export function docks(site: Yard) {
  const d = new Frame();
  for (const s of sides) duct(s, d);
  site.add(d.finish(), undefined, { range: 4770 });
  const supports = sides.map((s) => mount(s * 359, 0, 68));
  site.add(perch(), supports, { range: 8470 });
  site.add(gallery(), supports, { range: 1630, shadow: false });
}
export function dockHulls(boxes: Collider[]) {
  for (const s of sides) {
    boxes.push(
      { center: world(s * 359, 35.36, 68), size: [39, 5, 34] },
      { center: world(s * 359, -45, 68), size: [23, 154, 29] },
    );
    const [x, y, z] = arch(s, 8 / 17, 0);
    boxes.push({ center: world(x, y - 47, z), size: [19, 112, 17] });
    const n = 6;
    for (let i = 0; i < n; i++) {
      const a = arch(s, i / n, 0),
        b = arch(s, (i + 1) / n, 0);
      const [x, y, z] = arch(s, (i + 0.5) / n, 0);
      boxes.push({
        center: world(x, y, z),
        size: [42.5, 6.14 + Math.abs(b[1] - a[1]), 10],
        yaw: 0.395 * s,
      });
    }
  }
}
