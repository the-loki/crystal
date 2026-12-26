import { transform, type Vec3 } from "@crystal/geometry";
import { stack, tank } from "./depot.ts";
import {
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

export const padLevel = 102,
  quayLevel = 23;

function platform(f: Frame) {
  f.drum([0, 31, 0], 58, 16.3, concrete, 54, 24);
  f.drum([0, 41, 0], 48, 7.2, orange, 42, 24);
  f.drum([0, 56, 0], 34, 31, petrol, 25, 24);
  f.drum([0, 67, 0], 28.3, 4.12, windowpane, 28.3, 24);
  f.drum([0, 76, 0], 28, 18, steel, 49.71, 24);
  f.drum([0, 84, 0], 51.6, 7.38, iron, 55.47, 48);
  f.drum([0, 89, 0], 56, 3.21, vermilion, 56, 48);
  f.drum([0, 94, 0], 56.7, 7.91, cobalt, 56.7, 48);
  f.drum([0, padLevel - 3, 0], 54.8, 6, coal, 54.8, 96);
  for (let i = 0; i < 12; i++) {
    const a = (tau * i) / 12;
    const p = (r: number, y: number): Vec3 => [r * Math.cos(a), y, -r * Math.sin(a)];
    const spin: Vec3 = [0, a, 0];
    f.beam(p(51, 35), p(29, 74), 6.13, 7.44, steel);
    f.beam(p(52, 38), p(44, 76), 6.28, 7.73, ivory);
    f.block(p(48, 34), [17, 18, 14], iron, 2.22, spin);
    f.block(p(54, 36), [7, 10, 16], orange, 1.72, spin);
    f.block(p(53, 84), [9, 9.08, 15.47], petrol, 1.61, spin);
    f.block(p(55, 92), [6, 4.94, 13.1], windowpane, 0, spin);
    f.block(p(55, 97), [6.54, 5.44, 16.38], ivory, 1.14, spin);
    f.block(p(58, 97), [2.23, 2.13, 7.26], i % 3 ? amber : frost, 0, spin);
    f.block(p(54.31, 101), [4, 2.74, 5.5], i % 3 ? ceramic : frost, 0, spin);
  }
}
function control(f: Frame) {
  const x = -101,
    z = -28;
  f.hull(
    [
      [18, x, z, 35, 42],
      [46, x, z, 33, 38],
      [72, x, z, 23, 24],
      [137, x, z, 16, 21],
    ],
    ceramic,
    0.39,
  );
  f.block([x, 47, z], [65, 16, 76], petrol, 2.19);
  f.block([x, 49, z], [66, 7.62, 77.13], windowpane);
  f.block([x, 54, z], [67, 3.23, 78], ivory);
  f.block([x, 87, z], [33, 72, 43], cobalt, 2.91);
  f.block([x, 126, z], [42, 12, 49], orange, 3.18);
  f.drum([x, 132, z], 33, 9.23, iron, 37.56, 12);
  f.drum([x, 139, z], 35, 7, windowpane, 38, 12);
  f.drum([x, 145, z], 38, 5.38, ivory, 34, 12);
  f.drum([x, 151, z], 25, 7.21, petrol, 18, 14);
  f.drum([x, 156, z], 18, 5.81, yellow, 16.14, 14);
  f.drum([x, 163, z], 14, 9.47, iron, 10, 14);
  for (const k of sides) {
    f.block([x + 18 * k, 95, z], [7.47, 62, 32.1], steel, 1.56);
    f.block([x + 19 * k, 112, z], [8.81, 17.11, 27.51], vermilion);
    f.block([x + 19 * k, 113, z], [10.53, 4.41, 22.81], ivory);
    for (const d of sides) {
      f.block([x + 9 * d, 89, z + 22 * k], [7.13, 64, 8.36], petrol);
      f.block([x + 9 * d, 97, z + 26 * k], [3.74, 31, 2.36], yellow);
    }
    for (let j = 0; j < 5; j++) f.block([x, 70 + j * 9, z + 24 * k], [14, 3.1, 3.73], iron);
    f.drum([x + 22 * k, 153, z], 2.51, 14.16, steel, 1.41, 10);
    f.drum([x + 22 * k, 161, z], 1.57, 4.86, amber, 1.57, 10);
  }
  for (let j = 0; j < 24; j++) {
    const a = (tau * j) / 24;
    f.block([x + Math.cos(a) * 35.37, 139, z - Math.sin(a) * 35.37], [4.26, 8.28, 1.3], steel, 0, [
      0,
      a,
      0,
    ]);
  }
  f.block([-61, 93, -12], [52, 8.9, 23.5], petrol, 1.9);
  f.block([-61, 98, -12], [49, 3.78, 21.6], ivory);
  for (const d of sides) f.block([-61, 95, -12 + d * 12], [42, 3.8, 1.47], windowpane);
}
function base(f: Frame) {
  f.hull(
    [
      [-5, 0, 0, 145, 113],
      [19, 0, 0, 145, 113],
      [quayLevel, 0, 0, 141, 110],
    ],
    concrete,
    0.32,
  );
  f.block([0, 22.63, 0], [195, 1.44, 199], steel);
  for (const k of sides) {
    f.block([62 * k, 23.61, 0], [2.31, 0.97, 181], yellow);
    for (let i = 0; i < 7; i++) f.block([i * 15 - 45, 23.49, k * 85], [9, 0.77, 3.73], ivory);
  }
  for (const x of [-102, -67, -32]) {
    tank(f, x, quayLevel, 62);
  }
  for (const x of [83, 113])
    for (let i = 0; i < 3; i++)
      stack(f, x, quayLevel, -72 + 17 * i, ((x + i) % 3) + 1, i + Number(x === 83));
  f.block([99, 43, 26], [69, 41, 77.83], petrol, 3.17);
  f.block([99, 61, 26], [71, 13.72, 82], steel, 2.51);
  f.block([99, 62, 26], [73, 6.51, 83.47], windowpane);
  f.block([99, 68, 26], [72.1, 3.26, 83.81], ivory);
  for (let i = 0; i < 5; i++) {
    f.block([74 + i * 12, 39, 66], [10.57, 31, 4.03], iron);
    f.block([74 + i * 12, 37, 68], [7.27, 24, 2.14], ceramic);
    f.block([74 + i * 12, 54, 68], [8, 3.41, 3.81], orange);
    f.block([74 + i * 12, 56, 69], [6, 1.14, 2.66], amber);
  }
  f.block([116, 75, 26], [22, 12.1, 39], cobalt, 1.53);
  f.drum([90, 72, 26], 17, 7.2, steel, 17, 24);
  f.drum([90, 78, 26], 14.2, 8.78, orange, 14.2, 24);
}
export function eastport(yard: Landing) {
  const f = new Frame();
  base(f);
  platform(f);
  control(f);
  yard.add(f.finish(), [transform([harbor[0], 0, harbor[2]])], 2009, 8790);
}
