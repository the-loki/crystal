import { surface, transform, type Vec3 } from "@crystal/geometry";
import {
  amber,
  ash,
  beacon,
  black,
  chalk,
  cold,
  Draft,
  glass,
  half,
  iron,
  ochre,
  red,
  sides,
  tau,
  warning,
  zinc,
} from "./draft.ts";
import type { Station } from "./road.ts";
import { haulCircuit } from "./traffic.ts";
import type { Yard } from "./yard.ts";

const radius = 2.29;
function chassis() {
  const d = new Draft();
  d.block([0, 2.95, 0], [5.16, 2.47, 15.27], ash);
  d.block([0, 3.54, 7.36], [8.26, 2.09, 2.41], ochre);
  d.block([0, 5.27, 5.91], [9.54, 0.871, 5.41], ochre);
  d.block([0, 4.45, 8.52], [4.47, 2.68, 0.54], ash);
  d.block([0, 2.12, 8.31], [8.94, 0.69, 0.87], iron);
  d.block([2.36, 6.79, 6], [3.47, 2.51, 3.21], chalk);
  d.block([2.36, 7.2, 6.25], [3.64, 1.47, 3.86], glass);
  d.block([2.36, 8.09, 6.21], [3.87, 0.38, 4.28], ochre);
  d.block([-1.88, 6.28, 5.74], [3.81, 1.8, 3.17], ash);
  d.block([0, 4.92, -2.32], [9.13, 0.79, 11.91], iron);
  d.block([0, 6.31, -7.57], [9.6, 0.77, 3.8], ochre, [0.81, 0, 0]);
  d.block([0, 7.13, 3.41], [9.89, 4.48, 0.78], ochre);
  d.block([0, 9.06, 5.06], [9.92, 0.47, 4.55], ochre);
  for (const e of sides) {
    d.block([e * 4.56, 6.53, -2.43], [0.531, 3.38, 12.47], ochre, [0, 0, -e * 0.133]);
    d.block([e * 4.82, 8.16, -2.46], [0.63, 0.449, 12.97], ash);
    d.block([e * 3.39, 3.94, 8.61], [1.11, 0.68, 0.363], cold);
    d.block([e * 3.56, 4.47, -8.29], [1.24, 0.49, 0.66], beacon);
    d.block([e * 4.17, 9.43, 6.23], [0.52, 0.43, 0.51], amber);
    for (const z of [-4.84, 5.42])
      d.drum([e * 3.68, radius, z], radius, 2.16, black, 14, [0, 0, half]);
  }
  return d.mesh();
}
function stairs() {
  const d = new Draft();
  for (let i = 0; i < 7; i++) d.block([0, 3.32 + i * 0.35, 8.79], [4.09, 0.094, 0.15], iron);
  for (const e of sides) {
    for (let i = 0; i < 6; i++) {
      const z = -7.37 + 2.12 * i;
      d.block([e * 4.84, 6.27, z], [0.36, 3.51, 0.29], ochre, [0, 0, -e * 0.174]);
    }
    d.block([e * 4.75, 8.17, 2.75], [0.51, 2.44, 1.35], iron);
    d.block([e * 4.64, 6.69, 6.3], [0.118, 0.111, 3.97], ochre);
    d.block([e * 4.64, 6.06, 7.96], [0.11, 1.4, 0.11], ochre);
    d.block([e * 2.71, 2.34, 8.85], [1.51, 0.46, 0.21], warning);
    d.block([e * 3.17, 4.53, 8.67], [1.6, 0.15, 0.27], red);
    d.block([e * 4.87, 5.82, 7.31], [0.31, 0.28, 0.526], amber);
    d.block([e * 4.92, 5.29, -1.32], [0.18, 0.61, 3.46], chalk);
  }
  for (const x of [0.73, 2.67, 4.01]) d.block([x, 7.1, 8.21], [0.11, 1.91, 0.14], ash);
  for (const x of [-4.07, -2.99]) d.block([x, 4.01, 9.09], [0.14, 4.87, 0.149], ochre);
  for (let i = 0; i < 9; i++) d.block([-3.53, 1.89 + i * 0.515, 9.02], [1.19, 0.088, 0.2], zinc);
  d.drum([-2.94, 7.19, 4.67], 0.331, 2.65, iron, 9);
  d.drum([-2.94, 8.1, 4.67], 0.381, 0.216, black, 9);
  return d.mesh();
}

function axle() {
  const d = new Draft();
  for (const e of sides) {
    const at = (x: number, r: number, w: number, color: typeof iron) =>
      d.drum([x * e, 0, 0], r, w, color, 16, [0, 0, half]);
    at(4.76, 1.739, 0.26, ash);
    at(4.93, 1.19, 0.32, ochre);
    at(5.11, 0.827, 0.23, iron);
    at(5.26, 0.51, 0.24, ash);
    for (let i = 0; i < 12; i++) {
      const a = (tau * i) / 12;
      d.block([e * 3.68, 2.252 * Math.cos(a), 2.252 * Math.sin(a)], [2.24, 0.093, 0.443], ash, [
        a,
        0,
        0.011,
      ]);
      if (i % 2 === 0)
        d.block([e * 5.095, 0.947 * Math.cos(a), 0.947 * Math.sin(a)], [0.15, 0.224, 0.226], zinc, [
          a,
          0,
          0,
        ]);
    }
  }
  return d.mesh();
}

function load() {
  return surface(
    11,
    13,
    (u, v) => {
      const x = v * 2 - 1,
        z = u * 2 - 1;
      const rough = Math.sin(x * 14 + z * 3) * Math.cos(z * 18) + 0.53 * Math.cos(22 * x - z * 18);
      const y = 1.61 + 2.89 * Math.max(0, (1 - x * x) * (1 - z * z)) + rough * 0.39;
      return [x * 4.33, y, z * 5.14 - 1.98];
    },
    (u, v) => [0.172 + 0.074 * u, 0.063 + 0.036 * v, 0.017 + 0.033 * u],
  );
}

function wheelPair(out: Float32Array, m: Float32Array, z: number, angle: number) {
  const c = Math.cos(angle),
    s = Math.sin(angle);
  for (let j = 0; j < 3; j++) {
    out[j] = m[j];
    out[4 + j] = m[4 + j] * c + m[8 + j] * s;
    out[8 + j] = m[8 + j] * c - m[4 + j] * s;
    out[12 + j] = m[12 + j] + radius * m[4 + j] + z * m[8 + j];
  }
}

export function fleet(yard: Yard, path: Station[]) {
  const route = haulCircuit(path, (x, z) => yard.ground(x, z));
  const speed = 8.36;
  const vehicles = Array.from({ length: 48 }, (_, i) => {
    const from = (Math.floor(i / 3) * route.length) / 16 + [688, 786, 924][i % 3];
    const tint: Vec3 = i % 5 === 2 ? [0.852, 0.73, 0.808] : [1, 1, 1];
    return {
      from,
      tint,
      model: transform(),
      ore: { model: transform() },
      fore: { model: transform() },
      rear: { model: transform() },
    };
  });
  yard.add(chassis(), vehicles, { range: 4980, dynamic: true });
  yard.add(stairs(), vehicles, { range: 684, dynamic: true });
  yard.add(
    load(),
    vehicles.map((v) => v.ore),
    { range: 1760, dynamic: true, variant: 1302 },
  );
  yard.add(
    axle(),
    vehicles.flatMap((v) => [v.fore, v.rear]),
    { range: 645, dynamic: true },
  );
  return (time: number) => {
    for (const v of vehicles) {
      const distance = v.from + time * speed;
      const fill = route.pose(v.model, distance);
      wheelPair(v.fore.model, v.model, 5.42, distance / radius);
      wheelPair(v.rear.model, v.model, -4.84, distance / radius);
      const load = v.ore.model;
      load.set(v.model);
      for (let j = 0; j < 3; j++) {
        load[j + 12] += v.model[j + 4] * 5.21;
        load[j + 4] *= 0.012 + fill;
      }
    }
  };
}
