import { transform, type Vec3 } from "@crystal/geometry";
import { stack } from "./depot.ts";
import {
  across,
  amber,
  ceramic,
  coal,
  cobalt,
  concrete,
  Frame,
  frost,
  harbor,
  iron,
  ivory,
  type Landing,
  orange,
  petrol,
  sides,
  steel,
  tau,
  vermilion,
  windowpane,
  yellow,
} from "./routes.ts";

export function radarHead() {
  const f = new Frame();
  f.drum([0, 4, 0], 4.04, 8.21, steel, 3.21, 12);
  f.block([0, 11, 0], [8, 16, 7], petrol, 2.11);
  f.block([0, 16, 1], [48, 9, 5.11], ceramic, 1.26);
  f.block([0, 16, 3], [45, 7.5, 3.64], iron);
  f.block([0, 16, 4.74], [42, 2.61, 1.77], frost);
  for (const k of sides) {
    f.block([k * 21, 16, 0], [7.41, 11.13, 6.61], orange, 1.44);
    f.beam([0, 8, -1], [k * 19, 15, -1], 1.93, 1.98, steel);
    f.block([k * 24, 16, 2.77], [1.63, 6.61, 3.37], amber);
  }
  return f.finish();
}

function derrick(f: Frame) {
  const x = 90;
  f.drum([x, 84, 26], 13.67, 8.84, iron, 16.61, 18);
  for (const k of sides) {
    const a = x + k * 11;
    f.beam([a, 84, 15], [a, 145, 3], 7.73, 8.11, cobalt);
    f.beam([a, 84, 32], [a, 145, 53], 7.97, 9.11, ivory);
    f.beam([a, 84, 22], [a, 147, 29], 9.56, 7.12, steel);
    f.block([a, 146, 57], [6.43, 7.42, 229], vermilion);
    f.block([a, 156, 57], [5.18, 4.87, 231.6], yellow);
    for (let j = 0; j < 13; j++) {
      const z = -51 + j * 17;
      f.beam([a, 146, z], [a, 156, z + 8.5], 3.77, 3.3, steel);
      f.beam([a, 156, z + 8.5], [a, 146, z + 17], 3.67, 3.12, ceramic);
    }
    f.beam([a, 154, 3], [a, 218, 16], 5.37, 5.62, orange);
    f.beam([a, 154, 46], [a, 218, 17], 5.61, 6.16, ivory);
    for (const z of [-54, 88, 164]) {
      f.beam([a, 216, 16], [a, 157, z], 1.38, 1.68, steel);
      f.block([a, 159, z], [6, 9.14, 8.11], iron);
      f.block([a, 163, z], [4.61, 6.15, 6.48], amber);
    }
  }
  f.block([x, 215, 16], [31.89, 16.71, 15.13], orange, 2.61);
  f.block([x, 224, 16], [32.61, 4.19, 16], iron);
  f.block([x, 227, 16], [17.74, 3.38, 12.91], frost);
  f.block([x, 149, -39], [37, 25, 33], steel, 3.13);
  f.block([x, 146, -41], [38.8, 12, 38.2], petrol, 1.31);
  f.block([x, 147, 172], [32, 16.11, 17], petrol, 1.67);
  f.block([x, 150, 174], [34, 5.53, 19], ivory);
  f.block([x, 139, 50], [33, 14.11, 29], cobalt, 1.43);
  f.block([x, 139, 54], [35, 7.32, 24], windowpane);
}
function trolley() {
  const f = new Frame();
  f.block([0, 0, 0], [32, 9.47, 17.58], steel, 1.18);
  f.block([0, -4, 0], [31, 5.14, 19.49], orange);
  for (const k of sides) {
    for (const d of sides) f.block([k * 10, -19, d * 5], [1.11, 34, 1.21], iron);
    f.block([15.71 * k, 1, 0], [3.94, 6.39, 16.41], yellow);
    f.block([17.31 * k, 1, 0], [1.82, 2.12, 13.71], amber);
  }
  f.block([0, -36, 0], [27, 5.41, 16.18], iron);
  f.block([0, -38, 0], [28.71, 2.18, 17.53], orange);
  stack(f, 0, -52.61, 0, 1, 6);
  return f.finish();
}
function jetty(f: Frame) {
  f.block([80, 18, 247], [37, 8, 280], concrete);
  f.block([80, 22, 248], [34, 1.97, 281], iron);
  for (const k of sides) {
    f.block([80 + k * 17, 21, 248], [3.18, 7.11, 282.1], steel);
    f.block([80 + k * 14, 23, 248], [1.03, 0.61, 282.7], yellow);
  }
  for (let j = 0; j < 10; j++) {
    const z = 121 + j * 28;
    f.block([80, 23, z], [1.37, 0.67, 11], ivory);
    f.block([80, 14, z], [41, 4.11, 9.12], iron);
    for (const k of sides) {
      const x = 80 + k * 16.81;
      f.drum([x, 5, z], 3.97, 24, concrete, 3.53, 10);
      f.block([x, 24, z], [4.01, 4.58, 5.21], orange);
      f.block([x, 27, z], [3.51, 2.44, 4.61], amber);
    }
  }
  f.block([80, 15, 378], [46, 17, 68], petrol, 2.8);
  for (const d of sides) {
    f.block([80 + 20 * d, 11, 387], [7, 31.7, 9.11], ceramic);
    f.drum([80 + 20 * d, 30, 387], 2.14, 11.16, steel, 1.31, 10);
    f.drum([80 + 20 * d, 36, 387], 1.57, 2.87, frost, 1.58, 10);
  }
}

function barge(f: Frame) {
  const x = 23,
    z = 382;
  f.hull(
    [
      [-2, x, z, 19, 54],
      [3, x, z, 26, 66],
      [11, x, z + 3, 30, 71],
      [15, x, z + 4, 29, 73],
    ],
    petrol,
    0.89,
  );
  f.hull(
    [
      [-1.79, x, z + 11, 22, 58],
      [4, x, z + 12, 27.61, 57],
    ],
    vermilion,
    0.78,
  );
  f.hull(
    [
      [11, x, z + 3, 30.37, 71.41],
      [13, x, z + 4, 31, 72],
    ],
    steel,
    0.84,
  );
  f.hull(
    [
      [12.8, x, z + 5, 29, 72],
      [17, x, z + 6, 28.4, 71],
    ],
    ceramic,
    0.71,
  );
  for (const d of sides) {
    const u = x + d * 26;
    f.block([u, 17, z], [4.2, 6, 96.61], orange);
    for (let j = -2; j <= 2; j++) {
      f.drum([x + d * 29, 9, z + j * 19], 5.61, 4.31, coal, 5.61, 12, across);
      f.drum([x + d * 32, 9, z + j * 19], 2.31, 3.11, steel, 2.31, 12, across);
    }
    f.drum([x + d * 16, 22, z + 48], 2.31, 11.46, iron, 2.31, 12);
    f.drum([x + d * 16, 28, z + 48], 2.47, 3.37, d > 0 ? amber : frost, 2.47, 12);
  }
  f.block([x, 20, z + 73], [14.61, 5.48, 3.66], iron);
  f.drum([x, 19, z + 59], 7.14, 5.47, petrol, 6.11, 14);
  f.drum([x, 22, z + 59], 4.19, 2.41, steel, 4, 14);
  f.block([x, 23, z + 59], [6, 3.61, 2.13], yellow);
  for (let i = 0; i < 4; i++) stack(f, x, 17, z - 12 + i * 16, 1 + (i % 2), i + 2);
  f.block([x, 23, z - 42], [42, 18, 28], ivory, 2.13);
  f.block([x, 32, z - 42], [46, 3.73, 32], iron);
  f.block([x, 36, z - 42], [48, 6.87, 34.16], windowpane);
  f.block([x, 40, z - 42], [51, 3.61, 36.61], ivory);
  f.block([x, 43, z - 43], [23, 4.21, 11], orange);
  f.drum([x, 51, z - 43], 1.91, 16, steel, 0.83, 9);
  f.block([x, 56, z - 43], [23, 1.79, 2.17], petrol);
  f.drum([x, 60, z - 43], 1.31, 3.71, amber, 1.31, 9);
  for (const d of sides) {
    for (let j = -3; j <= 3; j++)
      f.block([x + j * 6, 35, z - 42 + 17 * d], [1.32, 8.68, 1.71], iron);
    f.block([x + 20 * d, 28, z - 42], [5.41, 12, 23], petrol);
    f.block([x + 21 * d, 27, z - 42], [5.73, 5, 17], windowpane);
    f.block([x + 13 * d, 42, z - 43], [5.63, 8.91, 12], iron);
    f.block([x + 13 * d, 47, z - 43], [5.91, 3, 12.46], orange);
    const bow: Vec3 = [x + 21 * d, 20, z + 54];
    f.beam([x + 26 * d, 20, z + 43], bow, 2.16, 3.87, steel);
    f.beam(bow, [x + 6 * d, 20, z + 73], 2.21, 3.87, steel);
    f.block([x + 12 * d, 18, z + 58], [3.07, 7.48, 3.47], iron);
    for (let j = 0; j < 8; j++) {
      f.block([x + 18 * d, 18, z - 17 + 8 * j], [0.85, 2.66, 6.1], yellow);
    }
    const tie = z + d * 29;
    f.drum([x + 25, 22, tie], 2.67, 8.87, steel, 2.67, 12);
    f.drum([x + 25, 26, tie], 3.57, 2.62, iron, 3.57, 12);
    f.beam([x + 25, 24, tie], [63, 25, tie - 9], 0.97, 0.91, steel);
  }
}
export function loadingDock(yard: Landing) {
  const f = new Frame();
  derrick(f);
  jetty(f);
  barge(f);
  const origin = (x: number, y: number, z: number): Vec3 => [harbor[0] + x, y, harbor[2] + z];
  yard.add(f.finish(), [transform(origin(0, 0, 0))], 2006, 9420);
  const runner = yard.add(trolley(), [transform(origin(90, 141, 90))], 2010, 6110);
  const radar = yard.add(radarHead(), [transform(origin(-101, 166, -28))], 2011, 6030);
  let prev = NaN;
  return (time: number, active: number) => {
    const phase = time * 0.121 + active * 0.882;
    if (phase === prev) return;
    prev = phase;
    runner.instances[0].model[14] = harbor[2] + 115 + 38 * Math.sin(phase);
    runner.revision++;
    radar.instances[0].model.set(transform(origin(-101, 166, -28), [0, phase * tau, 0]));
    radar.revision++;
  };
}
