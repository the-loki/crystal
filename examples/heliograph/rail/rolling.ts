import { multiply, transform, type Vec3 } from "@crystal/geometry";
import type { Instance } from "@crystal/renderer";
import { railFrame } from "./line.ts";
import {
  across,
  axial,
  chalk,
  Frame,
  iron,
  oxblood,
  saffron,
  sides,
  steel,
  zinc,
} from "./paint.ts";
import { cars, pitch, wheelbase } from "./traffic.ts";
import type { Yard } from "./yard.ts";

const spacing = [-2.18, 0, 2.18],
  radius = 0.86;
const axleRange = 64,
  truckRange = 309;

function wheelset() {
  const f = new Frame();
  f.drum([0, 0, 0], 0.224, 5.635, iron, 0.224, 10, across);
  for (const s of sides) {
    f.drum([2.25 * s, 0, 0], radius, 0.457, zinc, radius, 20, across);
    f.drum([1.97 * s, 0, 0], 0.941, 0.128, iron, 0.941, 20, across);
    f.drum([2.489 * s, 0, 0], 0.764, 0.07, steel, 0.764, 20, across);
    f.drum([2.541 * s, 0, 0], 0.577, 0.091, iron, 0.577, 16, across);
    for (let j = 0; j < 5; j++) {
      const q = (j * Math.PI * 2) / 5;
      f.block(
        [2.587 * s, 0.515 * Math.cos(q), 0.515 * Math.sin(q)],
        [0.076, 0.365, 0.08],
        j ? steel : chalk,
        0,
        [q, 0, 0],
      );
    }
  }
  return f.finish();
}

function truck() {
  const f = new Frame();
  f.block([0, 1.53, 0], [3.8, 0.5, 6.19], iron);
  for (const s of sides) {
    f.block([2.806 * s, 1.181, 0], [0.403, 0.347, 6.616], iron);
    f.block([2.881 * s, 1.637, 0], [0.717, 0.362, 6.173], steel);
    for (const d of spacing) {
      f.block([2.821 * s, 0.927, d], [0.491, 0.563, 0.728], iron);
      f.block([2.696 * s, 1.61, d], [0.791, 0.517, 0.93], iron);
    }
  }
  return f.finish();
}

function suspension() {
  const f = new Frame();
  for (const s of sides) {
    for (const d of spacing) {
      f.drum([3.091 * s, radius, d], 0.32, 0.172, steel, 0.32, 12, across);
      f.drum([3.165 * s, radius, d], 0.205, 0.114, zinc, 0.205, 8, across);
      f.drum([3.235 * s, radius, d], 0.133, 0.087, oxblood, 0.133, 6, across);
    }
    for (const t of sides) {
      f.block([2.91 * s, 0.763, t * 1.09], [0.65, 0.217, 1.548], steel);
      for (const d of [-0.281, 0.281]) {
        f.drum([2.947 * s, 1.197, t * 1.09 + d], 0.237, 0.737, steel, 0.237, 8);
        for (let k = 0; k < 4; k++)
          f.drum([2.947 * s, 0.936 + k * 0.164, t * 1.09 + d], 0.263, 0.086, iron, 0.263, 8);
      }
      f.beam([3.205 * s, 1.484, t * 1.831], [3.212 * s, 0.698, t * 1.307], 0.134, 0.143, saffron);
      f.block([3.11 * s, 1.504, t * 2.763], [0.366, 0.437, 0.76], iron);
    }
  }
  return f.finish();
}

function simplified() {
  const f = new Frame();
  for (const d of spacing)
    for (const s of sides) f.drum([2.295 * s, radius, d], radius, 0.627, steel, radius, 10, across);
  return f.finish();
}

function coupler() {
  const f = new Frame();
  f.block([0, 1.717, 0], [0.729, 0.459, 4.115], zinc);
  f.block([0, 1.735, 0], [1.197, 0.674, 1.322], steel);
  for (const s of sides) {
    f.block([0, 1.698, s * 0.447], [1.211, 0.718, 0.181], saffron);
    f.drum([0, 1.735, s * 1.437], 0.676, 1.023, iron, 0.676, 8, axial);
    f.pipe(
      [
        [1.101 * s, 1.923, -1.864],
        [0.986 * s, 1.21, -1.183],
        [0.917 * s, 0.984, 0],
        [0.986 * s, 1.21, 1.183],
        [1.101 * s, 1.923, 1.864],
      ],
      0.131,
      steel,
    );
  }
  return f.finish();
}

function model(d: number) {
  const { position, rotation } = railFrame(d);
  return transform(position, rotation);
}

export function rolling(yard: Yard, bodies: Instance[]) {
  const plan = cars.flatMap((_, i) =>
    sides.map((s) => ({
      offset: (s * wheelbase) / 2 - i * pitch,
      truck: { model: transform() },
      axles: spacing.map(() => ({ model: transform() })),
    })),
  );
  const trucks = plan.map((p) => p.truck);
  const active: Instance[] = [];
  const links = cars.slice(1).map(() => ({ model: transform() }));
  const close = { moving: true, shadow: false };
  yard.add(truck(), trucks, { ...close, kind: 2215, range: truckRange });
  yard.add(simplified(), trucks, { ...close, kind: 2215, from: axleRange, range: truckRange });
  yard.add(suspension(), trucks, { ...close, kind: 2215, range: 41 });
  yard.add(wheelset(), active, { ...close, kind: 2216 });
  yard.add(coupler(), links, { ...close, kind: 2217, range: 472 });
  const proxy = new Frame();
  for (const s of sides) proxy.block([0, 1.057, (s * wheelbase) / 2], [5.538, 1.764, 6.442], steel);
  yard.add(proxy.finish(), bodies, { ...close, kind: 2218, from: truckRange, range: 3820 });
  return (head: number, eye: Vec3) => {
    const roll = transform([0, radius, 0], [head / radius, 0, 0]);
    active.length = 0;
    for (const { truck, offset, axles } of plan) {
      const d = head + offset;
      truck.model.set(model(d));
      const m = truck.model;
      if (Math.hypot(m[12] - eye[0], m[13] - eye[1], m[14] - eye[2]) >= axleRange) continue;
      for (let i = 0; i < axles.length; i++) {
        axles[i].model.set(multiply(model(d + spacing[i]), roll));
        active.push(axles[i]);
      }
    }
    for (let i = 0; i < links.length; i++) links[i].model.set(model(head - (i + 0.5) * pitch));
  };
}
