import { surface, tube, type Vec3 } from "@crystal/geometry";
import { joint } from "../craft/joint.ts";
import { Frame, iron, ivory } from "../solar/frame.ts";
import {
  bronze,
  carbon,
  ember,
  horizon,
  ice,
  linen,
  mint,
  mount,
  saffron,
  sides,
  teal,
  vermilion,
  type Yard,
} from "./yard.ts";

export function contour(s: number, u: number, t: number): Vec3 {
  const h = s < 0 ? 414 : 457,
    span = s < 0 ? 381 : 352;
  const bend = Math.sin(Math.PI * t);
  const a = 69 + span * t ** 2.06;
  const b = 88 + span * (1 - (1 - t) ** 1.448);
  return [
    s * (a + u * (b - a)),
    5 + h * t,
    255 + 74 * t - 68 * bend + 54 * u - 63 * Math.sin(Math.PI * u) * bend,
  ];
}

const gores = [
  [0, 0.134, teal],
  [0.181, 0.317, linen],
  [0.322, 0.746, saffron],
  [0.781, 0.931, vermilion],
  [0.965, 1, mint],
] as const;
export function canopyPoint(s: number, a: number, b: number, u: number, v: number): Vec3 {
  const [x, y, z] = contour(s, a + (b - a) * u, 0.038 + 0.927 * v);
  const tuck = (b - a) * 3.66 * Math.sin(Math.PI * v) * Math.sin(Math.PI * u * 7) ** 2;
  return [x, y, z - tuck * Math.sin(Math.PI * v * 10) ** 2];
}
function canopy(s: number, panels: Frame, spine: Frame, detail: Frame) {
  for (const [a, b, tint] of gores) {
    const patch = (u: number, v: number) => canopyPoint(s, a, b, u, v);
    panels.add(surface(a === 0.322 ? 24 : 7, 40, patch, tint));
    for (const edge of [0, 1]) {
      const points = Array.from({ length: 33 }, (_, i) => patch(edge, i / 32));
      detail.pipe(points, 0.724, carbon);
    }
  }
  for (let i = 0; i < 11; i++) {
    const t = 0.038 + i * 0.0927;
    const arch = Array.from({ length: 41 }, (_, j) => contour(s, j / 40, t));
    const r = i % 5 === 0 ? 1.669 : 0.691;
    spine.pipe(arch, r, i % 5 === 0 ? bronze : carbon);
    for (const u of [0.163, 0.762, 0.953]) {
      const [x, y, z] = contour(s, u, t);
      detail.drum([x, y, z], r * 1.861, r * 2.9, iron, r * 1.22, 8);
    }
  }
}
function spars(s: number, d: Frame) {
  for (const edge of [0, 1]) {
    const n = 28,
      points = Array.from({ length: n + 1 }, (_, i) => contour(s, edge, i / n));
    d.add(tube(points, edge ? 5.324 : 8.5, 9, carbon, false));
    for (let i = 0; i < n; i++) {
      const [x, y, z] = points[i];
      const [u, v, w] = points[i + 1];
      const r = (edge ? 5.38 : 8.61) * (1.85 - i * 0.023);
      d.beam(
        [x, y, z],
        [u, v, w],
        r,
        r * 1.59,
        i === 20 || i === 23 ? vermilion : edge ? bronze : ivory,
      );
    }
    const [x, y, z] = points[n];
    d.hull(
      [
        [y - 10, x, z, 10, 13],
        [y + 13, x + 15 * s, z + 7, 8, 12],
        [y + 27, x + 39 * s, z + 19, 1.21, 3.73],
      ],
      edge ? teal : ivory,
    );
    d.drum([x + 38 * s, y + 26, z + 19], 2, 2.61, ember, 1, 7);
  }
  d.hull(
    [
      [-125, s * 79, 268, 43, 66],
      [-4, s * 79, 268, 32, 60],
      [24, s * 89, 249, 28, 51],
    ],
    teal,
  );
}
function skyline(site: Yard, beyond: number) {
  const panels = new Frame(),
    ribs = new Frame();
  for (const s of sides) {
    const spans: number[] = [];
    for (const [a, b, tint] of gores) {
      const n = a === 0.322 ? 6 : 2;
      panels.add(surface(n, 20, (u, v) => canopyPoint(s, a, b, u, v), tint));
      for (let i = 0; i <= n; i++) spans.push(a + ((b - a) * i) / n);
    }
    for (const edge of [0, 1]) {
      const samples = Array.from({ length: 17 }, (_, i) => contour(s, edge, i / 16));
      const [x, y, z] = samples[16];
      ribs.pipe(samples, edge ? 6.32 : 8.83, edge ? carbon : iron, 5);
      ribs.hull(
        [
          [y - 9, x, z, 10, 12],
          [y + 12, x + 14 * s, z + 7, 9, 13],
          [y + 27, x + 39 * s, z + 19, 1.23, 3.84],
        ],
        edge ? teal : ivory,
      );
    }
    for (const v of [0.038, 0.5015, 0.965]) {
      ribs.pipe(
        spans.map((u) => contour(s, u, v)),
        1.51,
        carbon,
        4,
      );
    }
  }
  const options = { beyond, range: horizon, shadow: false };
  site.add(panels.finish(), undefined, { ...options, variant: 1951 });
  site.add(ribs.finish(), undefined, options);
}
function windpipe() {
  const d = new Frame();
  d.block([0, -25, 0], [1.87, 50, 0.731], carbon);
  d.drum([0, -66, 0], 4.671, 36, teal, 3.914, 6);
  d.drum([0, -81, 0], 4.952, 2.517, ice, 4.952, 6);
  return d.finish();
}
function bell() {
  const d = new Frame();
  for (const s of sides)
    d.pipe(
      [
        [0, 0, 0],
        [s * 2.7, -41, 0],
        [s * 2.8, -52, 0],
      ],
      0.326,
      carbon,
      5,
    );
  d.drum([0, -46, 0], 2, 4, bronze, 1.18, 8);
  d.drum([0, -51.4, 0], 3.787, 6.86, carbon, 1.928, 9);
  d.drum([0, -55, 0], 4.16, 2.945, bronze, 5.34, 13);
  d.drum([0, -69, 0], 4.316, 25.7, teal, 4.212, 14);
  d.drum([0, -81.72, 0], 4.512, 1.754, ice, 4.622, 14);
  d.drum([0, -84, 0], 5.952, 3.1, bronze, 4.452, 14);
  d.drum([0, -86, 0], 5.966, 1.04, carbon, 5.912, 14);
  d.drum([0, -91.15, 0], 0.71, 9.5, bronze, 0.52, 7);
  d.drum([0, -95.997, 0], 1.468, 1.777, carbon, 1.426, 7);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    d.block([4.3 * Math.sin(a), -69, 4.3 * Math.cos(a)], [0.793, 21, 1.117], bronze, 0, [0, a, 0]);
  }
  return d.finish();
}
export function loom(site: Yard) {
  const panels = new Frame(),
    spine = new Frame(),
    detail = new Frame();
  const anchors: Float32Array[] = [];
  for (const s of sides) {
    canopy(s, panels, spine, detail);
    spars(s, spine);
    for (let i = 0; i < 10; i++) {
      const t = 0.212 + i * 0.071;
      const at = contour(s, 1, t);
      anchors.push(mount(...at).model);
      detail.drum(at, 6.13, 9.512, bronze, 6.915, 9);
    }
  }
  const range = 2840;
  site.add(panels.finish(), undefined, { variant: 1951, range });
  site.add(spine.finish(), undefined, { range });
  site.add(detail.finish(), undefined, { range: 2030, shadow: false });
  skyline(site, range);
  const bells = anchors.map(() => ({ ...mount(), parameter: 0 }));
  site.add(bell(), bells, { motion: "chime", variant: 1954, range: 2340 });
  const distant = bells.map(({ model }) => ({ model, parameter: 0 }));
  site.add(windpipe(), distant, { motion: "chime", variant: 1954, beyond: 2340, range: 9000 });
  return (time: number, active: number) => {
    for (const [i, item] of bells.entries()) {
      const t = i % 10;
      const height = 0.869 + 0.148 * t + 0.146 * Math.sin(1.66 * t);
      const angle =
        -0.144 +
        0.053 * Math.cos(time * 0.57 + i * 1.1) +
        0.131 * active * Math.sin(time * 0.628 - i);
      joint(item.model, anchors[i], 0, angle);
      for (let j = 4; j < 7; j++) item.model[j] *= height;
      distant[i].parameter = item.parameter =
        active * (0.7 + 0.29 * Math.sin(time * 3.5 - i * 0.59));
    }
  };
}
