import { surface, type Vec3 } from "@crystal/geometry";
import { joint } from "../craft/joint.ts";
import { axial, Frame, ivory, steel, tau } from "../solar/frame.ts";
import {
  bronze,
  carbon,
  ember,
  horizon,
  ice,
  linen,
  mount,
  saffron,
  sides,
  stationRange,
  teal,
  vermilion,
  type Yard,
} from "./yard.ts";

function wing(a: number, u: number, v: number): Vec3 {
  const angle = a + v * 2.039 + (u - 0.5) * 0.541;
  const r = 22 + 58 * Math.sin(v * Math.PI) ** 0.746 + Math.sin(u * Math.PI) * 4;
  return [r * Math.sin(angle), 52 + v * 262, r * Math.cos(angle)];
}

function shaft() {
  const d = new Frame();
  d.drum([0, 171, 0], 13, 286, teal, 7.7, 20);
  d.drum([0, 43, 0], 36, 17, carbon, 26, 36);
  d.drum([0, 52, 0], 28, 5, bronze, 25, 36);
  d.drum([0, 318, 0], 27, 9, carbon, 29, 24);
  d.drum([0, 327, 0], 39, 10, teal, 36, 24);
  d.drum([0, 332.8, 0], 35, 1.814, ice, 35, 24);
  d.drum([0, 336.1, 0], 37, 5.2, bronze, 38, 24);
  d.drum([0, 369, 0], 6, 68, teal, 4.19, 10);
  d.drum([0, 412, 0], 1.866, 31, carbon, 0.27, 7);
  d.drum([0, 423, 0], 1.21, 2, ember, 1.24, 7);
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12,
      x = Math.sin(a),
      z = Math.cos(a);
    d.block([36 * x, 328, 36 * z], [2.49, 12.6, 5.5], carbon, 0, [0, a, 0]);
    d.beam(
      [13 * x, 51, 13 * z],
      [7.87 * x, 315, 7.87 * z],
      1.68,
      1.24,
      i % 3 === 0 ? bronze : carbon,
    );
    if (i % 3 === 0) d.block([29 * x, 344, 29 * z], [2.91, 18, 4.027], saffron, 0, [0, a, 0]);
  }
  return d.finish();
}
function crown() {
  const d = new Frame();
  d.drum([0, 358, 0], 15, 6, carbon, 14, 20);
  d.drum([0, 363, 0], 14, 4, bronze, 13, 20);
  for (let i = 0; i < 8; i++) {
    const a = (i * tau) / 8;
    const node = (u: number, v: number): Vec3 => {
      const r = 12 + 31 * v,
        turn = a + u * 0.492 - 0.44 * v ** 1.2;
      return [r * Math.sin(turn), 358 + 31 * v ** 1.8 - 12 * u * v, r * Math.cos(turn)];
    };
    d.add(surface(4, 8, node, i % 2 ? linen : vermilion));
    d.pipe(
      Array.from({ length: 9 }, (_, j) => node(0, j / 8)),
      1.08,
      carbon,
      7,
    );
    d.beam(node(0, 1), node(1, 1), 1.67, 1.67, bronze);
    d.beam(node(0, 0.68), node(0, 0.79), 2.43, 2.08, ice);
  }
  return d.finish();
}
function braces(d: Frame, a: number) {
  for (const v of [0.222, 0.795]) {
    const y = 52 + v * 262;
    if (!a) d.drum([0, y, 0], 16, 12, carbon, 16, 12);
    if (!a) d.drum([0, y + 5, 0], 16.4, 1.615, bronze, 16.4, 12);
    for (const u of [0, 1]) {
      const point = wing(a, u, v);
      d.beam([0, y, 0], point, 3.44, 2.88, teal);
      d.beam([0, y + (v > 0.5 ? 17 : -17), 0], point, 1.177, 1.14, steel);
      d.drum(point, 2.34, 3.14, bronze, 1.94, 9);
    }
  }
  for (let i = 1; i < 16; i++) {
    const v = i / 16;
    d.pipe(
      Array.from({ length: 7 }, (_, k) => wing(a, k / 6, v)),
      0.42,
      i % 4 === 0 ? bronze : carbon,
      5,
    );
  }
}
function horizonRotor(site: Yard, pivot: Float32Array, wheel: Float32Array, top: Float32Array) {
  const fixed = new Frame(),
    cloth = new Frame(),
    blades = new Frame(),
    cap = new Frame();
  const beacon = [0.021, 0.317, 0.369, 0.5] as const;
  fixed.drum([0, 179, 0], 13, 315, teal, 7.861, 10);
  fixed.drum([0, 327, 0], 40, 17, teal, 36, 12);
  fixed.drum([0, 333, 0], 38, 1.933, beacon, 38, 12);
  fixed.drum([0, 409, 0], 1.872, 34, carbon, 0.41, 5);
  fixed.drum([0, 368, 0], 6, 72, teal, 4.26, 8);
  fixed.drum([0, -35, 0], 89, 136, teal, 71, 10);
  fixed.drum([0, 29, 0], 77, 17, carbon, 41, 10);
  fixed.drum([0, 13, 0], 84, 2.43, bronze, 83, 10);
  fixed.drum([0, 5, 0], 82, 3.46, beacon, 82, 10);
  fixed.drum([0, -3, -242], 28, 6, teal, 34, 16);
  fixed.block([0, -4, -145], [22, 6, 134], carbon);
  const rim = new Frame();
  rim.hoop(20, 1.83, -8, 2.32, beacon, 16);
  rim.drum([0, 0, 0], 23, 14, teal, 23, 16, axial);
  rim.drum([0, 0, -7], 7, 3, bronze, 7, 8, axial);
  const inlet = rim.finish();
  for (const s of sides) {
    fixed.block([s * 98, -36, -27], [59, 111, 137], teal);
    fixed.drum([s * 112, 1, -83], 31, 42, carbon, 27, 10, axial);
    fixed.add(inlet, [s * 112, 1, -104]);
    fixed.block([s * 110, -36, -84], [44, 72, 41], teal);
    fixed.block([s * 9, -2, -151], [1.51, 1.87, 136], ice);
  }
  for (let i = 0; i < 3; i++) {
    const a = (tau * i) / 3;
    cloth.add(surface(3, 18, (u, v) => wing(a, u, v), ivory));
    for (const u of [0, 1])
      blades.pipe(
        Array.from({ length: 19 }, (_, j) => wing(a, u, j / 18)),
        u ? 1.96 : 3.25,
        u ? saffron : carbon,
        4,
      );
  }
  for (let i = 0; i < 8; i++) {
    const a = (i * tau) / 8;
    cap.beam(
      [11 * Math.sin(a), 358, 11 * Math.cos(a)],
      [39 * Math.sin(a - 0.411), 384, 39 * Math.cos(a - 0.411)],
      13,
      3,
      i % 2 ? teal : carbon,
    );
  }
  const options = { beyond: stationRange, range: horizon, shadow: false };
  site.add(fixed.finish(), [{ model: pivot }], options);
  site.add(blades.finish(), [{ model: wheel }], { ...options, variant: 1954, motion: "rotor" });
  site.add(cloth.finish(), [{ model: wheel }], { ...options, variant: 1951, motion: "skin" });
  site.add(cap.finish(), [{ model: top }], { ...options, variant: 1954, motion: "crown" });
}
export function rotor(site: Yard) {
  const pivot = mount(0, 0, 242);
  site.add(shaft(), [pivot]);
  const d = new Frame(),
    cloth = new Frame(),
    rack = new Frame();
  for (let i = 0; i < 3; i++) {
    const a = (i * tau) / 3;
    cloth.add(surface(6, 48, (u, v) => wing(a, u, v), ivory));
    for (const u of [0, 1]) {
      d.pipe(
        Array.from({ length: 49 }, (_, j) => wing(a, u, j / 48)),
        u ? 1.83 : 3.12,
        u ? saffron : carbon,
        8,
      );
    }
    braces(rack, a);
  }
  const frame = mount(),
    top = mount();
  site.add(d.finish(), [frame], { motion: "rotor", variant: 1954 });
  site.add(cloth.finish(), [{ model: frame.model }], { motion: "skin", variant: 1951 });
  site.add(rack.finish(), [{ model: frame.model }], {
    motion: "brace",
    variant: 1954,
    range: 4520,
  });
  site.add(crown(), [top], { motion: "crown", variant: 1954 });
  horizonRotor(site, pivot.model, frame.model, top.model);
  return (time: number, active: number) => {
    joint(frame.model, pivot.model, 1, time * 0.182 + active * 0.814);
    joint(top.model, pivot.model, 1, -time * 0.443 - active * 1.612);
  };
}
