import type { Vec3 } from "@crystal/geometry";
import {
  amber,
  axial,
  coal,
  concrete,
  enamel,
  Frame,
  halfSpan,
  iron,
  ivory,
  marine,
  model,
  orange,
  sides,
  signal,
  steel,
  windowpane,
  world,
  type Yard,
} from "./alignment.ts";

export const track = 127;
export function rope(u: number) {
  return 405.5 + 44 * (u / halfSpan) ** 2;
}

function station() {
  const f = new Frame();
  f.hull(
    [
      [28, 0, 0, 28, 31],
      [335, 0, 0, 23, 26],
      [367, 0, 0, 18, 22],
      [382, 0, 0, 26, 26],
    ],
    concrete,
  );
  f.block([0, 383, 0], [55, 6.72, 57], iron);
  f.block([0, 394, 0], [46, 17, 48], enamel);
  f.block([0, 401, 0], [45, 7, 51], windowpane);
  f.block([0, 407, 0], [54, 7.4, 53], ivory);
  f.block([0, 417, 0], [42, 16, 51], steel);
  f.block([0, 422, 0], [49, 5, 52], orange);
  for (const s of sides) {
    f.block([s * 19, 436, 0], [6, 36, 9], enamel);
    f.block([s * 21, 438, 0], [6.72, 30, 4.7], ivory);
    f.block([s * 21, 443, 0], [6.9, 7, 5], orange);
    f.block([0, 440, 23 * s], [46, 34, 4.47], marine);
    f.block([0, 441, 25 * s], [36, 17, 2.7], windowpane);
    for (let i = -2; i <= 2; i++) f.block([i * 8, 434, 27 * s], [3.2, 36, 4.3], i ? iron : signal);
    for (const k of sides) {
      f.block([s * 29, 416, k * 22], [33, 3.78, 3.2], iron);
      f.beam([s * 47, 419, k * 22], [s * 24, 386, k * 22], 3.51, 4.98, steel);
      f.drum([s * 4.7, 449, k * 9], 3.57, 7, iron, 3.4, 16, axial);
      f.drum([s * 4.7, 449, k * 12.36], 3.66, 0.64, orange, 3.57, 16, axial);
    }
  }
  f.block([0, 456, 0], [53, 7.3, 59], enamel);
  f.block([0, 461, 0], [43, 4.21, 53], ivory);
  f.block([0, 465, 0], [28, 6.7, 32], iron, 0.84);
  f.block([0, 468, 0], [29, 2.8, 34], orange);
  for (let i = -2; i <= 2; i++) f.block([i * 5, 470, 0], [3.46, 2.91, 28], steel, 0.42);
  return f.finish();
}

function walkway() {
  const f = new Frame();
  f.block([0, 399, -43], [16, 6.4, 67], iron);
  f.block([0, 406, -43], [13, 11, 66], windowpane);
  f.block([0, 412, -43], [18, 5, 68], enamel);
  f.block([0, 414, -43], [19, 2, 69], ivory);
  for (const k of sides) {
    f.beam([k * 6, 399, -61], [k * 6, 362, -19], 3.38, 4.3, iron);
    f.beam([k * 6, 399, -36], [k * 6, 366, -79], 3.38, 4.3, iron);
    for (let n = 0; n < 6; n++)
      f.block([7 * k, 405, -29 - n * 9], [1.76, 15, 2.36], n % 3 ? steel : orange);
  }
  return f.finish();
}
function gondola() {
  const f = new Frame();
  f.block([0, -15, 0], [18.8, 8.34, 9.6], signal, 1.3);
  f.block([0, -13.86, 0], [19.17, 4.73, 9.88], windowpane, 0.81);
  f.block([0, -17.83, 0], [19.36, 1.64, 9.92], orange, 0.42);
  f.block([0, -19, 0], [15.87, 1.63, 8.74], iron);
  f.block([0, -11.2, 0], [20, 1.37, 10.68], ivory, 0.37);
  f.block([0, -10.22, 0], [14.89, 1.11, 8.72], steel);
  f.block([0, -1, 0], [9.41, 1.43, 5.42], iron);
  for (const side of sides) {
    f.beam([side * 3, -1, 0], [side * 6, -11, 0], 1.72, 1.23, steel);
    for (let j = -2; j <= 2; j++)
      f.block([j * 3.72, -14.53, side * 4.91], [0.52, 6.13, 0.71], iron);
    f.block([side * 9.61, -17.6, 0], [0.61, 0.67, 7.31], amber);
    for (const k of sides) f.drum([side * 3, 0.12, k * 2], 0.88, 1.19, coal, 0.88, 12, axial);
  }
  return f.finish();
}
export function tram(yard: Yard) {
  const points = sides.map((k) => model(k * halfSpan, 0, track));
  yard.add(station(), points);
  yard.add(walkway(), points);
  const wires = new Frame();
  for (const side of sides)
    for (const k of sides) {
      const path = Array.from({ length: 61 }, (_, i): Vec3 => {
        const u = i * 16 - halfSpan;
        return [u, rope(u), track + side * 9 + 2 * k];
      });
      wires.pipe(path, 0.307, steel);
    }
  yard.add(wires.finish(), undefined, 1700, 4300);
  const cars = yard.add(
    gondola(),
    sides.map(() => model()),
    1706,
    4300,
  );
  let last = NaN;
  return (time: number) => {
    if (time === last) return;
    last = time;
    const u = Math.sin(time * 0.023) * 462;
    for (const [i, { model: m }] of cars.instances.entries()) {
      const q = sides[i];
      const pos = world(q * u, rope(u), track + q * 9);
      m.set(pos, 12);
    }
    cars.revision++;
  };
}
