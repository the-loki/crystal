import { surface, torus, transform, type Vec3 } from "@crystal/geometry";
import {
  across,
  ceramic,
  concrete,
  Frame,
  frost,
  glass,
  iron,
  ivory,
  steel,
  tau,
} from "../solar/frame.ts";
import {
  base,
  bulb,
  type Collider,
  type HeightAt,
  type Mount,
  offset,
  red,
  slate,
  yellow,
} from "./site.ts";

// Surveyed winch locations and approximate operating altitude, in metres.
const anchors: Vec3[] = [
  [12640, 2027, -1736],
  [12880, 2136, -1856],
  [13152, 2024, -1680],
  [13096, 2124, -1184],
  [12912, 2028, -1200],
  [12752, 2184, -2128],
];

function payload() {
  const f = new Frame();
  f.block([0, 1.73, 0], [3.58, 3.43, 3.58], ivory, 0.54);
  f.block([0, 2.13, 0], [3.73, 1.25, 3.73], red, 0.43);
  f.drum([0, 3.75, 0], 2.91, 0.95, slate, 2.63, 24);
  f.drum([0, 0.36, 0], 1.49, 0.81, iron, 1.85, 16);
  for (const s of [-1, 1]) {
    f.block([s * 5.67, 2.8, 0], [8.29, 0.33, 3.13], glass, 0.12);
    f.block([s * 9.68, 2.8, 0], [0.29, 0.49, 3.19], frost);
    f.beam([s * 1.6, 1.24, 0], [s * 8.6, 2.67, 0], 0.2, 0.23, steel);
    for (let j = 0; j < 5; j++) {
      f.block([s * (2.11 + j * 1.77), 3, 0], [0.12, 0.12, 3.2], iron);
    }
    f.drum([0, 1.84, s * 1.72], 0.74, 0.86, iron, 0.64, 16, [Math.PI / 2, 0, 0]);
    f.drum([0, 1.84, s * 2.13], 0.52, 0.33, bulb, 0.49, 16, [Math.PI / 2, 0, 0]);
  }
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12,
      c = Math.cos(a),
      s = Math.sin(a);
    f.pipe(
      [
        [c * 2.33, 3.92, s * 2.33],
        [c * 6.83, 13.68, s * 6.83],
      ],
      0.115,
      iron,
    );
  }
  f.add(torus(6.81, 0.25, 60, 6, steel), [0, 13.6, 0]);
  f.drum([0, 11.44, 0], 1.84, 2.07, red, 3.51, 24);
  return f;
}

function envelope(distant = false) {
  const f = distant ? new Frame() : payload();
  f.add(
    surface(
      distant ? 24 : 144,
      distant ? 12 : 40,
      (u, v) => {
        const a = tau * u,
          phi = (v - 0.5) * Math.PI;
        const r =
          (1 - (distant ? 0 : 0.021 * Math.cos(24 * a))) *
          (16.1 + Math.sin(phi) * 0.17) *
          Math.cos(phi);
        return [r * Math.cos(a), 27 + 16 * Math.sin(phi), -r * Math.sin(a)];
      },
      [0.93, 0.86, 0.72, 0.2],
    ),
  );
  if (distant) {
    f.block([0, 1.72, 0], [3.71, 3.46, 3.71], red);
    f.block([0, 2.85, 0], [18, 0.56, 3.21], glass);
    f.drum([0, 8.3, 0], 1.31, 8.44, slate, 2.44, 6);
    return f;
  }
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12;
    const cable: Vec3[] = [];
    for (let j = 0; j <= 32; j++) {
      const phi = (j / 32 - 0.5) * Math.PI;
      const r = 15.895 * Math.cos(phi);
      cable.push([r * Math.cos(a), 27 + 16 * Math.sin(phi), r * Math.sin(a)]);
    }
    f.pipe(cable, 0.085, ivory);
  }
  f.drum([0, 42.94, 0], 2.51, 0.78, red, 2.1, 24);
  f.drum([0, 43.71, 0], 0.71, 1.09, bulb, 0.54, 14);
  return f;
}

function winch() {
  const f = new Frame();
  f.drum([0, -1, 0], 6.92, 4.9, concrete, 6.37, 20);
  f.drum([0, 1.69, 0], 5.32, 0.9, iron, 4.91, 20);
  f.drum([0, 3.66, 0], 1.72, 4.44, steel, 1.72, 24, across);
  for (const s of [-1, 1]) {
    f.drum([s * 2.09, 3.66, 0], 2.27, 0.64, red, 2.27, 24, across);
    f.block([s * 3.09, 3, 0], [1.65, 3.5, 4.05], ceramic, 0.34);
    f.block([s * 3.11, 4.84, 0], [1.22, 0.61, 3.38], yellow, 0.2);
  }
  return f;
}

export function sondes(add: Mount, heightAt: HeightAt) {
  const origins = anchors.map(([x, , z]): Vec3 => [x, heightAt(x, z), z]);
  add({ name: "winch", model: winch(), poses: origins.map((p) => base(p)), near: 6100 });
  const cable = new Frame();
  cable.pipe(
    [
      [0, 0, 0],
      [0, 1, 0],
    ],
    0.109,
    iron,
  );
  const tethers = add({
    name: "tethers",
    model: cable,
    poses: origins.map((p) => base(offset(p, 0, 5, 0))),
    moving: true,
    near: 5200,
  });
  const sizes = [1, 0.86, 0.73, 1.17, 0.81, 1.04];
  const poses = origins.map((p, i) => transform(p, [0, i * 1.71, 0], sizes[i]));
  const bags = add({
    name: "sondes",
    model: envelope(),
    distant: { model: envelope(true), from: 2470 },
    poses,
    moving: true,
    variant: 1803,
  });
  bags.forEach((bag, i) => {
    bag.metallic = [0.18, 0.5, 0.73, 0.21, 0.71, 0.39][i];
  });
  return (time: number, active: number) => {
    for (let i = 0; i < anchors.length; i++) {
      const m = tethers[i].model,
        balloon = bags[i];
      const length = anchors[i][1] - m[13],
        phase = time * 0.111 + i * 3.6;
      m[4] = length * (0.074 + 0.022 * Math.sin(phase) + 0.033 * Math.sin(0.37 * phase));
      m[6] = length * (0.026 * Math.cos(0.7 * phase) - 0.04);
      m[5] = Math.sqrt(length * length - m[4] * m[4] - m[6] * m[6]);
      for (let j = 0; j < 3; j++) balloon.model[j + 12] = m[j + 12] + m[j + 4];
      balloon.parameter = Math.max(0, Math.sin(time * 3.25 + i * 0.81)) ** 12 * (4 + active * 7);
    }
  };
}

export function winchHulls(out: Collider[]) {
  const levels = [1766.56, 1734.25, 1723.81, 1925.75, 1852.56, 1638.5];
  anchors.forEach(([x, , z], i) => {
    out.push({ center: [x, levels[i] + 1, z], size: [9, 7, 9] });
  });
}
