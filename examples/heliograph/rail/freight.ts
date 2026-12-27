import { multiply, surface, transform, type Vec3 } from "@crystal/geometry";
import type { Instance } from "@crystal/renderer";

import { ramp } from "../solar/frame.ts";
import { chalk, Frame, iron, oxblood, saffron, sides, steel, wine, zinc } from "./paint.ts";
import type { Yard } from "./yard.ts";

function bunker() {
  const f = new Frame();
  for (const s of sides) {
    f.block([s * 3.648, 4.922, 0], [0.324, 0.366, 26.381], wine);
    f.block([s * 3.526, 3.014, 0], [0.631, 0.773, 28.614], iron);
    f.block([s * 3.841, 3.112, 0], [0.094, 0.227, 26.98], oxblood);
    for (let i = 0; i < 9; i++) {
      const p = i - 4,
        z = p * 3.152;
      f.beam([s * 3.674, 4.856, z], [s * 3.811, 7.93, z], 0.255, 0.339, wine);
      f.beam([s * 3.439, 2.812, z * 0.846], [s * 3.663, 4.958, z], 0.318, 0.436, steel);
    }
    for (const t of sides) {
      f.block([s * 3.831, 5.011, t * 10.986], [0.176, 0.318, 2.566], chalk);
      f.block([s * 3.865, 3.147, t * 13.376], [0.172, 0.38, 0.413], saffron);
      f.beam([s * 3.453, 2.862, t * 14], [s * 3.641, 6.244, t * 13.457], 0.29, 0.366, wine);
    }
  }
  return f.finish();
}

function service() {
  const f = new Frame();
  for (const s of sides) {
    for (const t of sides) {
      f.block([s * 3.486, 2.593, t * 14.376], [1.143, 0.369, 1.267], steel);
      f.block([s * 3.739, 2.824, t * 14.656], [0.382, 0.227, 0.493], saffron);
      f.pipe(
        [
          [s * 3.606, 2.665, t * 14.677],
          [s * 3.944, 3.44, t * 14.778],
          [s * 3.951, 7.974, t * 14.702],
          [s * 3.59, 8.12, t * 13.572],
        ],
        0.058,
        zinc,
      );
    }
    for (const t of sides) f.block([s * 3.83, 5.297, t * 11.003], [0.141, 0.112, 2.466], saffron);
    f.block([s * 3.706, 6.45, 1.558], [0.18, 1.552, 2.61], steel);

    f.block([s * 3.825, 5.863, 1.548], [0.06, 0.063, 2.14], saffron);
    for (let i = 0; i < 9; i++) {
      const z = (i - 4) * 3.152;
      f.block([s * 3.785, 5.121, z], [0.285, 0.538, 0.435], oxblood);
      f.block([s * 3.891, 7.597, z], [0.214, 0.437, 0.432], iron);
    }
    const x = s * 2.265;
    for (const t of sides)
      for (const y of [2.437, 7.962])
        f.block([x + 0.53 * t, y, s * 14.484], [0.207, 0.178, 0.958], iron);
    for (const t of sides) f.block([x + 0.53 * t, 5.258, s * 14.788], [0.111, 6.066, 0.186], zinc);
    for (let j = 0; j < 10; j++)
      f.block([x, 2.776 + 0.568 * j, s * 14.869], [1.089, 0.099, 0.163], j === 9 ? saffron : steel);
  }
  return f.finish();
}

function pile(a: number, b: number): Vec3 {
  const x = b * (3.383 - 0.793 * ramp(Math.abs(a), 0.941, 1));
  const lip = Math.max(0, (Math.abs(a) - 0.804) * 5.12);
  const spread = 1 - Math.max(Math.abs(b), lip);
  const crag =
    0.824 +
    0.203 * Math.sin(a * 8.2 + 0.763 * b) +
    0.088 * Math.sin(a * 20 - b * 6) +
    0.067 * Math.sin(413 * a + 81 * b);
  return [x, Math.max(0, spread) * crag, a * 13.978];
}

function mound(density: number) {
  return surface(
    32 * density,
    8 * density,
    (u, v) => pile(u * 2 - 1, v * 2 - 1),
    [0.292, 0.127, 0.064, 0.8],
  );
}

function stones() {
  const f = new Frame();
  let seed = 762173;
  function vary() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (let i = 0; i < 114; i++) {
    const [x, y, z] = pile(vary() * 1.778 - 0.889, vary() * 1.711 - 0.855);
    const l = 0.386 + vary() * 0.437;
    const r = 0.098 + 0.239 * vary();
    const h = 0.167 + 0.41 * r;
    f.drum(
      [x, Math.min(1.013, y - 0.042), z],
      r,
      h,
      [0.451 * l, 0.194 * l, 0.107 * l, 0.8],
      r * (0.603 + 0.276 * vary()),
      5,
      [vary() - 0.5, vary() * 6, vary() - 0.5],
    );
  }
  return f.finish();
}

function serials() {
  const f = new Frame();
  for (const s of sides) {
    f.add(
      surface(
        1,
        1,
        (u, v) => [s * 3.815, 6.554 + (v - 0.5) * 1.098, 1.531 - s * (u - 0.5) * 1.881],
        steel,
      ),
    );
  }
  return f.finish();
}
export function freight(yard: Yard, cars: Instance[]) {
  const active: Instance[] = [];
  const loads = cars.map(
    (_, i): Instance => ({
      model: transform(),
      tint: i % 3 === 0 ? [0.773, 0.918, 1.156] : [1, 1, 1],
    }),
  );
  const close = { moving: true, shadow: false };
  yard.add(bunker(), cars, { ...close, kind: 2226, range: 984 });
  yard.add(service(), cars, { ...close, kind: 2227, range: 184 });
  // A dark blue tint selects the serial without adding light to reflections.
  yard.add(
    serials(),
    cars.map(({ model }, i) => ({ model, tint: [1, 1, (i + 1) / 32] as const })),
    { ...close, kind: 2231, range: 184 },
  );
  yard.add(stones(), active, { ...close, kind: 2232, range: 81 });
  yard.add(mound(2), active, { ...close, kind: 2230, range: 142 });
  yard.add(mound(1), active, { ...close, kind: 2230, from: 142, range: 3150 });
  return (fill: number) => {
    active.length = 0;
    if (fill <= 0) return;
    const y = 3.031 + fill * 4.139;
    const slope = Math.min(1, (y - 3.031) / (5.119 - 3.031));
    const upper = Math.max(0, (y - 5.119) / (8.311 - 5.119));
    const scale: Vec3 = [
      (1.859 + 1.395 * slope + 0.121 * upper) / 3.383,
      0.091 + 0.911 * fill,
      (9.334 + 4.009 * slope + 0.648 * upper) / 13.978,
    ];
    const frames = [0, Math.PI].map((yaw) => transform([0, y, 0], [0, yaw, 0], scale));
    for (const [i, load] of loads.entries()) {
      load.model.set(multiply(cars[i].model, frames[i % 2]));
      active.push(load);
    }
  };
}
