import { surface, transform, type Vec3 } from "@crystal/geometry";
import {
  across,
  amber,
  axial,
  ceramic,
  coal,
  concrete,
  elevation,
  Frame,
  frost,
  glass,
  iron,
  ivory,
  orange,
  ramp,
  type Site,
  steel,
  tau,
  type Update,
  windowpane,
  yaw,
  zero,
} from "./frame.ts";

export const instruments = [
  { pivot: [1635, 277, -8463], scale: 1 },
  { pivot: [1698, 247.9, -8954], scale: 0.7 },
] as const;
function gallery() {
  const f = new Frame();
  f.drum([0, -91, 0], 91, 15, concrete, 87, 48);
  f.drum([0, -55, 0], 81, 59, ceramic, 73, 48);
  f.drum([0, -38, 0], 76, 16, windowpane, 80, 48);
  f.drum([0, -26, 0], 83, 7, ivory, 83, 48);
  f.drum([0, -18, 0], 76, 11, iron, 76, 48);
  f.drum([0, -11, 0], 84, 4.81, orange, 84, 48);
  f.drum([0, -7, 0], 80, 4.6, steel, 79, 48);
  for (let i = 0; i < 24; i++) {
    const a = (tau * i) / 24;
    const p = (r: number, y: number): Vec3 => [r * Math.sin(a), y, r * Math.cos(a)];
    f.beam(p(84, -86), p(75, -49), 3.3, 5.41, steel);
    f.beam(p(78, -51), p(82, -24), 2.9, 4.83, iron);
    f.block(p(79, -18), [7.54, 10, 5.67], i % 6 ? steel : orange, 0, [0, a, 0]);
    if (i % 4 === 0) {
      f.block(p(82, -65), [13, 35, 16], iron, 0, [0, a, 0]);
      for (let j = 0; j < 5; j++)
        f.block(p(90, -78 + j * 6), [10.4, 3.17, 1.61], ceramic, 0, [0, a, 0]);
      f.block(p(87, -33), [9.41, 1.47, 2.11], amber, 0, [0, a, 0]);
    }
  }
  return f.finish();
}
function shell(side: number) {
  const f = new Frame();
  const point = (a: number, b: number, r: number): Vec3 => [
    side * r * Math.sin(a),
    r * Math.cos(a) * Math.sin(b),
    r * Math.cos(a) * Math.cos(b),
  ];
  // Split at the meridian and slide both shells on parallel transverse rails.
  f.add(
    surface(
      42,
      21,
      (u, v) => point(v * tau * 0.25, (side > 0 ? u : 1 - u) * Math.PI, 76),
      ivory,
      (_, __, p) => p,
    ),
  );
  for (let i = 0; i < 7; i++) {
    const a = i * 0.204;
    f.pipe(
      Array.from({ length: 31 }, (_, j) => point(a, (j * Math.PI) / 30, 76.13)),
      i ? 0.66 : 2.35,
      i ? steel : iron,
    );
  }
  for (let i = 1; i <= 12; i++) {
    const b = (Math.PI * i) / 13;
    f.pipe(
      Array.from({ length: 16 }, (_, j) => point((tau * j) / 60, b, 76.32)),
      0.483,
      ceramic,
      5,
    );
  }
  for (let i = 0; i < 3; i++) {
    f.pipe(
      Array.from({ length: 41 }, (_, j) => point(0.019 + i * 0.051, (Math.PI * j) / 40, 76.48)),
      1.11,
      i === 0 ? orange : ceramic,
    );
  }
  f.drum([side * 74, 0, 0], 13, 8, steel, 13, 24, across);
  f.drum([side * 79, 0, 0], 9.7, 3, orange, 9.7, 24, across);
  f.drum([side * 81, 0, 0], 6.84, 2, iron, 6.84, 24, across);
  for (let i = 0; i < 17; i++) {
    const a = (i * Math.PI) / 17;
    f.block(
      [side * 75 * Math.sin(a), 0.07, 75 * Math.cos(a)],
      [7, 6.42, 14.62],
      i % 4 ? steel : ivory,
      0,
      [0, side * a, 0],
    );
  }
  return f.finish();
}
function deck() {
  const f = new Frame();
  f.drum([0, -3, 0], 78, 6.1, iron, 78, 48);
  for (const s of [-1, 1]) {
    for (const sign of [-1, 1]) {
      f.block([s * 61, -2, sign * 39], [84, 4.07, 6.71], steel);
      f.block([s * 101.11, 0, sign * 39], [4.14, 6.93, 7.32], orange);
      f.block([s * 101.3, 3.5, sign * 39], [3.84, 1.42, 7.1], frost);
    }
  }
  f.block([0, 5, 0], [39, 15, 41], coal);
  for (const s of [-1, 1]) {
    f.block([s * 17, 14, 0], [3.6, 28, 24], iron);
    f.drum([s * 17, 25, 0], 10, 4, steel, 10, 24, across);
    f.drum([s * 19, 25, 0], 8, 2, orange, 8, 24, across);
  }
  return f.finish();
}
function objective() {
  const f = new Frame();
  f.drum([0, 0, -54], 12, 102, iron, 13, 32, axial);
  f.drum([0, 0, -24], 14.67, 44, ceramic, 14.31, 32, axial);
  for (const z of [-43, -36, -24, -12, -2]) {
    f.drum([0, 0, z], 15.2, 3.74, z === -12 ? orange : iron, 15.2, 32, axial);
  }
  for (const s of [-1, 1])
    f.pipe(
      [
        [s * 13, -4, -64],
        [s * 14, -4, -26],
        [s * 14, -4, -1],
      ],
      0.88,
      steel,
    );
  f.hoop(12.87, 2.32, 3, 7, steel, 48);
  f.hoop(12.41, 2.91, 6.35, 1.78, coal, 48);
  f.hoop(12.03, 0.76, 6.88, 0.9, frost, 48);
  f.add(
    surface(
      48,
      7,
      (u, v) => [
        12.87 * v * Math.cos(-u * tau),
        12.87 * v * Math.sin(-u * tau),
        1.8 * (1 - v * v) + 0.395,
      ],
      glass,
      (_, __, [x, y]) => [x * 0.022, y * 0.022, 1],
    ),
  );
  f.drum([0, 0, 5.2], 2.93, 1.89, iron, 2.9, 24, axial);
  f.drum([0, 0, 6.24], 1.47, 0.72, steel, 1.32, 16, axial);
  for (let i = 0; i < 3; i++) {
    const a = (tau * i) / 3;
    f.beam([0, 0, 5.2], [12.87 * Math.cos(a), 12.87 * Math.sin(a), 5.2], 0.39, 0.53, iron);
  }
  f.drum([0, 0, -99], 14.17, 16, steel, 14.17, 24, axial);
  f.drum([0, 0, -105], 14.7, 5, orange, 14.7, 24, axial);
  return f.finish();
}

export function domes(site: Site): Update {
  const models = () => instruments.map(({ pivot, scale }) => transform(pivot, zero, scale));
  site.add(gallery(), models());
  const a = site.add(shell(-1), models()),
    b = site.add(shell(1), models());
  const mount = site.add(deck(), models()),
    lenses = site.add(objective(), models(), 1404);
  let last = NaN;
  return (_, __, active) => {
    if (active === last) return;
    last = active;
    for (const [i, { pivot, scale }] of instruments.entries()) {
      const turn =
        Math.PI + yaw + (i ? 1.71 : -1.36) * (1 - ramp(active, 0.075 + i * 0.11, 0.741 + i * 0.17));
      const slide = (0.92 + 18.13 * ramp(active, 0.14, 0.58)) * scale;
      const pitch = elevation * ramp(active, 0.19, 0.92);
      const reach = (55 + 32.4 * ramp(active, 0.59, 0.956)) * scale;
      const [x, y, z] = pivot,
        cs = Math.cos(turn),
        sn = Math.sin(turn),
        r = reach * Math.cos(pitch);
      mount.instances[i].model.set(transform(pivot, [0, turn, 0], scale));
      a.instances[i].model.set(transform([x - cs * slide, y, z + sn * slide], [0, turn, 0], scale));
      b.instances[i].model.set(transform([x + cs * slide, y, z - sn * slide], [0, turn, 0], scale));
      lenses.instances[i].model.set(
        transform(
          [x + r * sn, y + reach * Math.sin(pitch) + 25 * scale, z + r * cs],
          [-pitch, turn, 0],
          scale,
        ),
      );
    }
    for (const row of [a, b, mount, lenses]) row.revision++;
  };
}
