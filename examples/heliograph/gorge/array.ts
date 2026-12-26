import { surface, transform, type Vec3 } from "@crystal/geometry";
import {
  across,
  amber,
  axial,
  ceramic,
  coal,
  concrete,
  enamel,
  Frame,
  glass,
  iron,
  ivory,
  model,
  orange,
  ramp,
  sides,
  signal,
  steel,
  tau,
  windowpane,
  world,
  type Yard,
  zero,
} from "./alignment.ts";

export const aerial = world(-611, 495, -238);

function pedestal() {
  const f = new Frame();
  f.hull(
    [
      [282, 0, 0, 48, 47],
      [363, 0, 0, 48, 47],
      [378, 0, 0, 43, 41],
    ],
    concrete,
  );
  f.drum([0, 379, 0], 42, 11, enamel, 43, 32);
  f.drum([0, 388, 0], 37, 13, iron, 34, 32);
  f.drum([0, 403, 0], 34, 20, windowpane, 35, 48);
  f.drum([0, 413, 0], 38, 6, concrete, 39, 48);
  f.drum([0, 415, 0], 39.5, 2.6, orange, 39.5, 48);
  f.drum([0, 419, 0], 26, 11, iron, 23, 40);
  f.drum([0, 427, 0], 23, 7, steel, 21, 32);
  f.drum([0, 439, 0], 17, 19, ivory, 15, 24);
  f.drum([0, 449, 0], 19, 4, enamel, 19, 24);
  for (let i = 0; i < 16; i++) {
    const a = (i * tau) / 16;
    const p = (r: number, y: number): Vec3 => [Math.sin(a) * r, y, Math.cos(a) * r];
    f.beam(p(35, 387), p(36, 412), 1.76, 3.49, i % 4 ? ivory : orange);
    f.block(p(37, 398), [8, 8.93, 4.44], enamel, 0, [0, a, 0]);
    f.block(p(39, 400), [5.9, 7.13, 1.61], steel, 0, [0, a, 0]);
    f.block(p(39.87, 400), [3.9, 4.4, 0.41], iron, 0, [0, a, 0]);
    f.beam(p(24, 427), p(16, 446), 1.91, 3.13, steel);
  }
  return f.finish();
}

function gimbal() {
  const f = new Frame();
  f.drum([0, -43, 0], 14, 6, iron, 14, 24);
  f.drum([0, -40, 0], 16, 4.13, signal, 16, 32);
  f.drum(zero, 4, 39, iron, 3.33, 16, across);
  for (const side of sides) {
    f.hull(
      [
        [-39, side * 8, 0, 5.32, 9.71],
        [-17, side * 14.17, 0, 4.46, 7.2],
        [1, side * 14.7, 0, 4, 7],
      ],
      enamel,
    );
    f.beam([side * 13, -37, -6], [side * 19, -1, -4], 2.13, 2.56, ivory);
    f.drum([side * 16.98, 0, 0], 7.93, 7.44, steel, 7.75, 22, across);
    f.drum([side * 20.17, 0, 0], 6.67, 3.68, orange, 6.54, 22, across);
    f.drum([side * 22.4, 0, 0], 4.16, 1.36, coal, 4.01, 18, across);
  }
  return f.finish();
}

function reflector() {
  const f = new Frame();
  const p = (u: number, v: number, d = 0): Vec3 => [
    37 * v * Math.cos(u),
    37 * v * Math.sin(u),
    7 + 13 * v * v + d,
  ];
  f.add(surface(72, 14, (u, v) => p(-tau * u, v), ivory));
  f.add(surface(72, 10, (u, v) => p(tau * u, v, -0.72), enamel));
  f.hoop(36.39, 1.29, 19.67, 1.93, orange, 72);
  f.hoop(25, 1, 12, 2.24, steel, 60);
  f.drum([0, 0, 2], 7.86, 11, enamel, 10.97, 28, axial);
  f.drum([0, 0, 8], 8.43, 2.92, coal, 7.71, 28, axial);
  f.drum([0, 0, -7], 5.34, 10, ceramic, 6.44, 18, axial);
  f.drum([0, 0, -13], 6.73, 3, steel, 6.32, 16, axial);
  for (let j = 0; j < 24; j++) {
    const a = (tau * j) / 24;
    f.pipe([p(a, 0.21, -2), p(a, 0.7, -2.43), p(a, 1, -1.3)], 0.73, j % 6 ? steel : ivory);
    f.beam(p(a, 0.19, -8), p(a, 0.84, -2), 0.74, 1.14, steel);
    f.pipe(
      [p(a, 0.2, 0.19), p(a, 0.56, 0.18), p(a, 0.76, 0.17), p(a, 0.98, 0.19)],
      0.13,
      ceramic,
      5,
    );
    if (j % 6 === 0) {
      f.beam(p(a, 0.84, 0.43), [0, 0, 34], 0.57, 0.94, iron);
      f.block(p(a, 1, 0), [3, 3, 2.58], signal);
    }
  }
  f.drum([0, 0, 34], 2.43, 8, steel, 3.8, 12, axial);
  f.drum([0, 0, 37], 4.01, 4.23, coal, 4.02, 12, axial);
  f.drum([0, 0, 39.32], 3.44, 0.91, amber, 3.44, 18, axial);
  f.drum([0, 0, 39.78], 2.79, 0.93, glass, 2.73, 18, axial);
  return f.finish();
}

export function tracking(yard: Yard) {
  yard.add(pedestal(), [model(-611, 0, -238)]);
  const cradle = yard.add(gimbal(), [transform(aerial)]),
    dish = yard.add(reflector(), [transform(aerial)], 1705);
  let azimuth = NaN,
    elevation = NaN;
  return (time: number, active: number, craft: Vec3) => {
    const x = craft[0] - aerial[0],
      y = craft[1] - aerial[1],
      z = craft[2] - aerial[2];
    const d = Math.hypot(x, z);
    const blend = ramp(active, 0.16, 0.87) * (1 - ramp(Math.hypot(d, y), 760, 1170));
    // Scan about the target bearing. Blending two wrapped headings jumps at the rear meridian.
    const heading = Math.atan2(x, z) + (1 - blend) * 0.8 * Math.sin(time * 0.21);
    const pitch = -(1 - blend) * 1.144 - blend * Math.max(-0.11, Math.atan2(y, d));
    if (azimuth === heading && elevation === pitch) return;
    azimuth = heading;
    elevation = pitch;
    cradle.instances[0].model.set(transform(aerial, [0, heading, 0]));
    dish.instances[0].model.set(transform(aerial, [pitch, heading, 0]));
    cradle.revision++;
    dish.revision++;
  };
}
