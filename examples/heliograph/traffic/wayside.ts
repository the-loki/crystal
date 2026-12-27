import { transform, type Vec3 } from "@crystal/geometry";
import type { HeightAt } from "../flight/terrain.ts";
import { stack, tank } from "./depot.ts";
import {
  type Allows,
  amber,
  ceramic,
  coal,
  cobalt,
  concrete,
  Frame,
  frost,
  iron,
  ivory,
  type Landing,
  orange,
  petrol,
  ramp,
  sides,
  steel,
  vermilion,
  windowpane,
  yellow,
} from "./routes.ts";

const shelters = [
  [-10008, -592, 0.71, true],
  [13528, 9512, -0.827, false],
  [-5288, 6520, 2.34, false],
  [-2640, -6888, -0.136, true],
  [6800, 1976, 0.187, false],
] as const;
const soundings = [
  [3220, 5520],
  [3184, 5750],
  [3460, 5910],
  [5288, 1296],
  [5519, 1176],
  [1210, 3624],
  [1266, 3924],
  [979, 4055],
] as const;
export function roadside(heightAt: HeightAt, allows: Allows) {
  const camps = shelters
    .filter(([x, z]) => allows(x, z, 86) && heightAt(x, z) > 2)
    .map(([x, z, yaw, fuel]) => ({ x, z, y: heightAt(x, z), yaw, fuel }));
  const buoys = soundings.filter(([x, z]) => allows(x, z, 22) && heightAt(x, z) < -2.5);
  return { camps, buoys };
}

function aerial(f: Frame) {
  f.drum([-37, 13, 21], 11.81, 19, petrol, 9, 12);
  f.drum([-37, 21, 21], 10, 6.7, orange, 10, 12);
  f.drum([-37, 33, 21], 6, 22, steel, 3, 10);
  f.drum([-37, 47, 21], 9, 8, iron, 11, 12);
  f.drum([-37, 48, 21], 11.47, 3.16, frost, 11.47, 12);
  f.drum([-37, 56, 21], 4, 16, ivory, 1.68, 10);
  for (const d of sides) {
    f.beam([-37 + 14 * d, 6, 21], [-37, 49, 21], 2.38, 2.43, steel);
    f.block([-37 + 13 * d, 11, 21], [5, 12.31, 6.73], cobalt);
    f.block([-37 + 12 * d, 62, 21], [6.11, 9.44, 4.71], orange);
  }
  f.block([-37, 62, 21], [31.74, 5.1, 4], ceramic);
  f.block([-37, 62, 23], [28, 2.11, 1.37], coal);
  f.drum([-37, 69, 21], 1.17, 12.13, iron, 1, 8);
  f.drum([-37, 76, 21], 1.3, 3.42, amber, 1.31, 8);
}
function camp(fuel: boolean) {
  const f = new Frame();
  f.hull(
    [
      [-13, 0, 0, 61, 46],
      [2, 0, 0, 61, 46],
      [6, 0, 0, 57, 42],
    ],
    concrete,
  );
  f.block([0, 5.76, 0], [104, 1.07, 78], steel);
  aerial(f);
  f.block([-24, 15, -17], [48, 20, 29], petrol, 1.61);
  f.block([-24, 21, -17], [49, 4.61, 30.16], windowpane);
  f.block([-24, 25, -17], [52, 3.73, 34], ivory);
  for (let i = 0; i < 4; i++) {
    f.block([-45 + 14 * i, 17, -17], [3.43, 24.18, 33], cobalt);
    f.block([-43 + 13 * i, 27, -17], [7, 2.71, 24], iron);
  }
  if (fuel) {
    for (const z of [-18, 17]) tank(f, 27, 6, z);
    f.pipe(
      [
        [27, 17, -18],
        [9, 17, -18],
        [9, 17, 17],
        [27, 17, 17],
      ],
      1.74,
      yellow,
    );
  } else {
    for (let i = 0; i < 4; i++) stack(f, 27, 6, -26 + i * 17, 1 + (i % 2), 2 + i);
    f.block([46, 13, -5], [8.39, 16, 42], orange, 1.29);
    f.block([46, 23, -5], [7.41, 4.8, 27], ceramic);
  }
  for (const d of sides) {
    f.drum([d * 46, 15, 36], 1.41, 21, iron, 0.84, 9);
    f.block([d * 46, 26, 36], [8.71, 4.81, 3.81], steel);
    f.block([d * 46, 27, 36], [6.47, 3.74, 4.11], amber);
  }
  f.block([-9, 6.51, 19], [3.17, 0.71, 39], yellow);
  return f.finish();
}

function buoy() {
  const f = new Frame();
  f.drum([0, 0, 0], 9, 4.61, coal, 12, 16);
  f.drum([0, 3, 0], 12.11, 2.78, orange, 10.41, 16);
  f.drum([0, 5, 0], 9, 3.11, petrol, 7, 16);
  f.drum([0, 10, 0], 5, 9.17, ivory, 3.81, 14);
  f.drum([0, 14, 0], 4.6, 3.88, vermilion, 4.6, 14);
  f.drum([0, 17, 0], 5.14, 2.48, iron, 6.1, 14);
  f.drum([0, 19, 0], 5.2, 2.44, amber, 5.2, 14);
  f.drum([0, 21, 0], 6.12, 1.83, steel, 5.43, 14);
  f.drum([0, 24, 0], 1.61, 5.87, iron, 1.19, 9);
  for (const d of sides) {
    f.beam([d * 4, 8, 0], [d * 12, 10, 0], 6.81, 1.1, cobalt);
    f.beam([d * 5, 8.97, 0], [d * 12, 10.87, 0], 4.81, 0.88, glassPanel);
    f.beam([d * 7, 4, 0], [d * 10, 10, 0], 1.11, 1.27, steel);
  }
  f.block([0, 27, 0], [13, 2, 2.22], ceramic);
  f.block([0, 27, 1.21], [10.21, 0.97, 1.37], frost);
  return f.finish();
}
const glassPanel = [0.027, 0.077, 0.141, 0.7] as const;

export function markers(yard: Landing) {
  const { camps, buoys } = roadside(yard.heightAt, yard.allows);
  for (const fuel of [true, false]) {
    const models = camps
      .filter((c) => c.fuel === fuel)
      .map((c) => transform([c.x, c.y, c.z], [0, c.yaw, 0]));
    if (models.length) yard.add(camp(fuel), models, 2015, 3920);
  }
  if (!buoys.length) return;
  const floats = yard.add(
    buoy(),
    buoys.map(([x, z]) => transform([x, 0, z])),
    2016,
    3810,
  );
  return (time: number, craft: Vec3) => {
    for (const [j, { model }] of floats.instances.entries()) {
      const [x, z] = buoys[j];
      const h = Math.hypot(x - craft[0], z - craft[2]);
      const sweep = 1 - ramp(h, 64, 211);
      const swell = 1 + 0.436 * sweep;
      const phase = 1.26 * time + j * 2.94;
      model.set(
        transform(
          [x, 0.51 * swell * Math.sin(phase), z],
          [
            0.042 * swell * Math.sin(phase * 0.86),
            j * 4.09,
            0.071 * swell * Math.cos(phase * 0.77),
          ],
        ),
      );
      floats.instances[j].parameter = sweep;
    }
    floats.revision++;
  };
}
