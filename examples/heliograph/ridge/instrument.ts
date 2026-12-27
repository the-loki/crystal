import { surface, torus, transform, type Vec3 } from "@crystal/geometry";
import {
  across,
  amber,
  axial,
  ceramic,
  coal,
  concrete,
  Frame,
  frost,
  glass,
  iron,
  ivory,
  polar,
  ramp,
  steel,
  tau,
  windowpane,
} from "../solar/frame.ts";
import {
  base,
  bulb,
  type Collider,
  type HeightAt,
  ice,
  type Mount,
  offset,
  path,
  red,
  slate,
  summit,
  yellow,
} from "./site.ts";

const cradle = offset(summit, 0, 61, 0);
const radius = 33;
const focus = 26;
const depth = (r: number) => (r * r) / (4 * focus);
const edge = depth(radius);

function panels(distant = false) {
  const dish = new Frame();
  // An upward facing paraboloid in instrument space, tilted as one assembly.
  dish.add(
    surface(
      distant ? 40 : 144,
      distant ? 8 : 30,
      (u, v) => {
        const r = radius - (radius - 2.22) * v;
        return polar(r, u * tau, depth(r));
      },
      [0.84, 0.83, 0.77, 0.3],
      (u, v) => {
        const r = radius - (radius - 2.22) * v;
        return polar(-r / (2 * focus), u * tau, 1);
      },
    ),
  );
  dish.add(
    surface(
      distant ? 40 : 104,
      distant ? 6 : 12,
      (u, v) => {
        const r = 2.22 + (radius - 2.22) * v;
        return polar(r, u * tau, depth(r) - 0.53);
      },
      slate,
    ),
  );
  dish.hoop(radius - 0.11, 0.61, edge - 0.2, 1.28, red, distant ? 40 : 128);
  if (distant) {
    for (let i = 0; i < 4; i++) {
      const a = (tau * (i + 0.5)) / 4;
      dish.pipe([polar(30.46, a, depth(30.46)), polar(1.84, a, focus)], 0.49, red);
    }
    dish.drum([0, 0, focus], 2.28, 5.71, ivory, 2.81, 10, axial);
    dish.block([0, -4, -9], [19.71, 11.7, 11.22], slate);
    return dish;
  }
  dish.hoop(radius - 0.98, 0.47, edge + 0.02, 0.35, ivory, 128);
  for (const r of [7, 14, 21, 28, 32]) dish.hoop(r, 0.52, depth(r) - 2.1, 0.94, steel, 80);
  for (let i = 0; i < 32; i++) {
    const angle = (tau * i) / 32;
    const rib = (r: number) => polar(r, angle, depth(r) - 2.54);
    dish.pipe(
      path(10, (t) => rib(5 + t * 28)),
      0.32,
      i % 4 ? ceramic : red,
    );
    dish.pipe([rib(33), polar(33, angle, edge)], 0.34, iron);
    for (let r = 7; r <= 28; r += 7) {
      const next = Math.min(33, r + 7);
      dish.pipe([rib(r), polar(next, angle + tau / 32, depth(next) - 2.54)], 0.15, steel);
    }
    if (i % 4 === 0)
      dish.block(polar(33.12, angle, edge + 0.22), [1.19, 4.6, 0.82], yellow, 0.16, [0, 0, angle]);
  }
  dish.drum([0, 0, -2], 4.1, 5.2, iron, 3.54, 40, axial);
  dish.drum([0, 0, 0.63], 2.65, 1.6, glass, 2.1, 32, axial);
  return dish;
}

function braces(dish: Frame) {
  dish.drum([0, 0, -4.82], 8.44, 4.82, iron, 6.78, 44, axial);
  dish.drum([0, 0, -7.21], 8.69, 1.23, red, 8.72, 44, axial);
  dish.drum([0, 0, -8.86], 6.39, 2.81, slate, 6.87, 40, axial);
  dish.hoop(6.8, 0.41, -7.95, 0.41, ceramic, 56);
  dish.hoop(2.91, 1.07, 0.31, 0.67, iron, 56);
  dish.hoop(4.04, 0.29, 0.41, 0.41, red, 56);
  dish.hoop(3.36, 0.19, 0.71, 0.18, frost, 48);
  for (let i = 0; i < 16; i++) {
    const a = (tau * i) / 16;
    const p = (r: number, z: number) => polar(r, a, z);
    dish.pipe(
      [p(5.54, -9.01), p(15.41, -0.08), p(28, depth(28) - 2.19)],
      0.36,
      i % 2 ? red : ivory,
    );
    dish.pipe([p(5.54, -9.01), polar(14.86, a + tau / 16, -0.08)], 0.176, steel);
    dish.pipe([p(6.54, -7.94), p(5.36, -4.42)], 0.34, ivory);
    dish.drum(p(3.64, 0.74), 0.17, 0.22, steel, 0.17, 8, axial);
    dish.block(p(32.73, edge - 0.99), [1.52, 1.42, 2.84], iron, 0.15, [0, 0, a]);
    dish.block(p(33.61, edge - 0.09), [0.44, 1.15, 0.53], i % 4 ? amber : bulb, 0.09, [0, 0, a]);
  }
  for (const s of [-1, 1]) {
    dish.beam([s * 4, 0, -6.5], [s * 7, -7, -15], 1.54, 1.41, steel);
    dish.beam([s * 6, 4, -4], [s * 8, -4, -15], 1.24, 1.17, red);
    dish.block([s * 6.5, -6.79, -14.11], [7.53, 7.22, 5.71], slate, 0.65);
    for (let j = 0; j < 7; j++) {
      dish.block([s * 6.44, j - 9.86, -17.1], [6.18, 0.72, 1.15], ceramic, 0, [-0.25, 0, 0]);
    }
    dish.block([s * 6.41, -3.16, -14.14], [7.88, 0.72, 6.26], yellow, 0.17);
    dish.block([s * 6.41, -3.3, -17.38], [5.42, 0.27, 0.47], amber);
  }
}

function horn(dish: Frame) {
  for (let i = 0; i < 4; i++) {
    const a = (tau * (i + 0.5)) / 4;
    const start = polar(30.46, a, depth(30.46));
    const tip = polar(1.84, a, focus);
    dish.pipe([start, tip], 0.38, red);
    dish.pipe([polar(29.7, a + 0.12, depth(29.7)), tip], 0.14, iron);
    dish.pipe([polar(30.1, a - 0.12, depth(30.1)), tip], 0.14, iron);
    dish.drum(start, 0.94, 1.22, coal, 0.72, 14, axial);
  }
  dish.drum([0, 0, focus - 0.42], 2.16, 4.86, ivory, 2.81, 32, axial);
  dish.drum([0, 0, focus + 2.53], 2.83, 1.11, red, 2.49, 32, axial);
  dish.drum([0, 0, focus + 3.24], 1.51, 0.34, glass, 1.41, 32, axial);
  dish.add(torus(1.94, 0.24, 36, 8, frost), [0, 0, focus + 3.2], axial);
  for (let i = 0; i < 8; i++)
    dish.block(polar(2.51, (tau * i) / 8, focus), [0.7, 0.81, 2.47], iron, 0.13, [
      0,
      0,
      (tau * i) / 8,
    ]);
}

function mount() {
  const turntable = new Frame();
  turntable.drum([0, -34, 0], 14.94, 1.54, steel, 14.73, 64);
  turntable.drum([0, -32, 0], 13.87, 2.61, red, 13.17, 64);
  for (const side of [-1, 1]) {
    const x = side * 9.61;
    for (let j = 0; j < 4; j++) {
      turntable.block([x, -24 + j * 4, -3], [6.45, 0.73, 9.37], j % 2 ? steel : red);
    }
    for (let i = 0; i < 16; i++) {
      const a = (tau * i) / 16;
      turntable.drum(
        [x + side * 4.48, -2 + 1.91 * Math.cos(a), -3 + 1.91 * Math.sin(a)],
        0.23,
        0.57,
        coal,
        0.23,
        8,
        across,
      );
    }
    turntable.pipe(
      [
        [x + side * 2, -28, -7],
        [x + side * 2, -12, -7],
        [x + side * 3, -7, -5],
        [x + side * 3, -4, -4],
      ],
      0.52,
      iron,
    );
    turntable.pipe(
      [
        [x + side * 2, -26, 4],
        [x + side * 2, -14, 4],
        [x + side * 3, -6, 0],
      ],
      0.31,
      yellow,
    );

    turntable.hull(
      [
        [-31, x, 0, 3.09, 10.9],
        [-27, x, 0, 3.11, 9.64],
        [-2, x, -3, 2.6, 3.85],
        [1, x, -3, 2.48, 3.65],
      ],
      ivory,
    );
    turntable.pipe(
      [
        [x, -27, 7],
        [x, -10, -6],
        [x, 0, -4],
      ],
      0.92,
      red,
    );
    turntable.pipe(
      [
        [x, -27, -9],
        [x, -5, -4],
      ],
      0.68,
      steel,
    );
    turntable.drum([x, -2, -3], 4.17, 6.8, iron, 4.17, 32, across);
    turntable.drum([x + side * 3.68, -2, -3], 3.67, 1.26, red, 3.67, 32, across);
    turntable.drum([x + side * 4.39, -2, -3], 2.41, 0.26, steel, 2.41, 32, across);
  }
  return turntable;
}

function basement(h: HeightAt) {
  const a = new Frame();
  const [cx, y, cz] = summit;
  a.drum([0, 2, 0], 28, 5.26, concrete, 26, 64);
  a.drum([0, 12, 0], 19, 16, slate, 14, 60);
  a.drum([0, 4.56, 0], 23, 1.43, steel, 24, 60);
  a.drum([0, 6.82, 0], 17.71, 3.25, iron, 17.71, 56);
  a.add(torus(23.17, 0.61, 76, 6, red), [0, 5.51, 0]);
  a.add(torus(25.19, 0.18, 84, 6, steel), [0, 26.82, 0]);
  a.add(torus(25.19, 0.12, 84, 6, yellow), [0, 26.16, 0]);
  for (let i = 0; i < 60; i++) {
    const a0 = (i * tau) / 60;
    const ring = (r: number, y: number): Vec3 => [r * Math.cos(a0), y, r * Math.sin(a0)];
    a.pipe([ring(25.19, 25.1), ring(25.19, 26.83)], 0.103, steel);
    if (i % 3) continue;
    a.block(ring(23.94, 16.72), [1.32, 0.58, 4.89], red, 0.09, [0, -a0, 0]);
    a.block(ring(24.5, 16.76), [0.73, 0.35, 2.77], amber, 0.09, [0, -a0, 0]);
    a.block(ring(18.1, 10.39), [2.16, 9.1, 2.77], steel, 0.26, [0, -a0, 0]);
    a.block(ring(19.35, 10.39), [1.36, 5.21, 1.45], glass, 0.14, [0, -a0, 0]);
  }
  a.drum([0, 17, 0], 24, 4.81, ivory, 26, 64);
  a.drum([0, 21.2, 0], 24.71, 5.2, windowpane, 25.16, 72);
  a.drum([0, 24.4, 0], 27, 1.73, ivory, 26.44, 72);
  a.drum([0, 25.6, 0], 17.1, 1.16, coal, 16.21, 68);
  a.add(torus(25.66, 0.48, 72, 8, red), [0, 23.36, 0]);
  a.add(torus(25.21, 0.18, 72, 8, frost), [0, 19, 0]);
  for (let i = 0; i < 48; i++) {
    const angle = (tau * i) / 48;
    const pt = (r: number, level: number): Vec3 => [
      r * Math.cos(angle),
      level,
      r * Math.sin(angle),
    ];
    a.pipe([pt(24.94, 18.2), pt(25.91, 24.2)], i % 3 ? 0.16 : 0.33, i % 3 ? steel : ivory);
    if (i % 3) continue;
    const [x, , z] = pt(22, 0),
      ground = h(cx + x, cz + z) - y - 3;
    a.drum([x, ground / 2, z], 2.37, 2 - ground, concrete, 1.94, 12);
    a.pipe([pt(22, 3), pt(19, 17)], 0.75, red);
    a.pipe([pt(23.25, 3), pt(23, 16)], 0.53, ivory);
    a.block(pt(26.13, 24.89), [1.86, 0.89, 1.88], ice, 0.31, [0, -angle, 0]);
  }
  return a;
}

export function instrument(add: Mount, heightAt: HeightAt) {
  const dish = panels();
  horn(dish);
  braces(dish);
  const gimbal = base(cradle),
    pivot = base(cradle);
  add({ name: "summit", model: basement(heightAt), poses: [base(summit)] });
  const [head] = add({
    name: "dish",
    model: dish,
    distant: { model: panels(true), from: 3210 },
    poses: [gimbal],
    moving: true,
    variant: 1801,
  });
  add({ name: "gimbal", model: mount(), poses: [pivot], moving: true, variant: 1804 });
  return (time: number, active: number, craft: Vec3) => {
    const search = -1.01 + 1.23 * Math.sin((time - 18) * 0.128);
    const west = cradle[0] - craft[0],
      north = cradle[2] - craft[2];
    // The receiver follows the approach corridor only. Park before a target
    // crosses behind the pedestal, avoiding a 360-degree rewind at the seam.
    const lock = active * ramp(west, 0, 124);
    const target = -Math.PI * 0.5 - Math.atan2(north, Math.max(west, 0.01));
    const yaw = search + lock * (target - search);
    const altitude = Math.atan2(craft[1] - cradle[1], Math.hypot(west, north));
    const pitch =
      (0.34 + 0.21 * Math.sin(time * 0.43)) * (1 - lock) +
      lock * Math.min(0.78, Math.max(0.11, altitude));
    head.parameter = active;
    gimbal.set(transform(cradle, [-pitch, yaw, 0]));
    pivot.set(transform(cradle, [0, yaw, 0]));
  };
}

export function towerHulls(out: Collider[]) {
  out.push({ center: offset(summit, 0, 12, 0), size: [46, 27, 46] });
  out.push({ center: offset(summit, 0, 41, 0), size: [23, 34, 25] });
  out.push({ center: cradle, size: [50, 54, 50] });
  for (let i = 0; i < 8; i++) {
    const a = (i * tau) / 8;
    out.push({ center: offset(summit, 22 * Math.cos(a), -10, 22 * Math.sin(a)), size: [4, 22, 4] });
  }
}
