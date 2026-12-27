import { multiply, transform } from "@crystal/geometry";
import {
  across,
  ceramic,
  coal,
  enamel,
  Frame,
  frost,
  halfSpan,
  iron,
  ivory,
  model,
  orange,
  ramp,
  sides,
  steel,
  tau,
  type Yard,
  zero,
} from "./alignment.ts";
import { cliff } from "./weather.ts";

function hinge() {
  const f = new Frame();
  f.block([0, -2, -5], [13, 7, 9], iron, 0.72);
  f.drum(zero, 3.11, 14.2, steel, 3.11, 14, across);
  for (const s of sides) {
    f.block([s * 5.5, -5, -3], [2.47, 12, 5.7], enamel, 0.42);
    f.drum([s * 6.7, 0, 0], 2.83, 1.74, orange, 2.83, 14, across);
    f.drum([s * 7.69, 0, 0], 1.86, 1, coal, 1.76, 12, across);
  }
  return f.finish();
}
function vane() {
  const f = new Frame();
  f.block([0, 0, 6], [7, 4, 9], enamel, 0.6);
  f.block([0, -0.41, 8], [8.76, 2.8, 3.14], orange, 0.33);
  f.block([0, 0.04, 15], [7.43, 2.3, 12], iron, 0.82);
  f.block([0, -0.72, 19], [6.89, 1.43, 13.94], ivory, 0.24);
  for (const k of sides) {
    f.beam([k * 3.65, 0, 1], [k * 3.41, 0, 20], 1.52, 2.16, ceramic);
    f.beam([k * 3.4, 0, 20], [k * 2.26, 0, 26], 1.57, 1.39, orange);
    f.pipe(
      [
        [k * 2.2, -1.89, 4],
        [k * 2.9, -2.2, 7],
        [k * 2.92, -2.13, 21],
        [k * 1.87, -1.61, 25],
      ],
      0.24,
      steel,
    );
    f.block([k * 2.99, -1.64, 17], [0.58, 0.64, 9.45], orange);
    f.block([k * 3.12, -1.92, 17], [0.21, 0.29, 7.38], frost);
    f.block([k * 3.48, 1.07, 14], [0.57, 0.55, 11.41], frost);
    f.block([k * 3.4, -1.26, 16], [0.77, 0.68, 8.56], steel);
  }
  for (let j = 0; j < 5; j++) {
    f.block([0, -1.58, 11.25 + j * 2.54], [4.42, 0.51, 1.99], iron, 0.17);
    f.block([0, -1.97, 11.25 + j * 2.54], [3.64, 0.37, 1.43], steel, 0.13);
    f.block([0, -2.19, 11.25 + j * 2.54], [2.68, 0.23, 0.42], j === 2 ? frost : coal);
    f.block([0, 1.18, 10.4 + j * 2.39], [4.81, 0.67, 1.65], coal, 0.17);
    f.block([0, 1.54, 10.4 + j * 2.39], [3.77, 0.16, 0.74], steel);
  }
  f.block([0, -2.13, 5.27], [5.65, 0.71, 4.44], iron, 0.29);
  f.block([0, -2.59, 5.27], [3.96, 0.45, 2.47], orange, 0.19);
  f.block([0, -2.89, 5.27], [2.61, 0.36, 1.11], coal, 0.12);
  f.block([0, 0.61, 23.7], [6.53, 2.23, 4.64], enamel, 0.41);
  f.block([0, 0.2, 26.6], [6.17, 3.8, 1.51], coal, 0.52);
  f.block([0, 0.17, 27.43], [5.12, 2.83, 0.87], frost, 0.37);
  f.block([0, 0.56, 24.1], [4.51, 2.94, 2.54], frost, 0.34);
  return f.finish();
}

export function vanes(yard: Yard) {
  const sockets = Array.from({ length: 16 }, (_, i) => {
    const a = (tau * (i + 0.5)) / 16;
    return model(-halfSpan + 48 * Math.sin(a), 495.2, cliff + 48 * Math.cos(a), a);
  });
  yard.add(hinge(), sockets);
  const row = yard.add(
    vane(),
    sockets.map(() => transform()),
    1704,
  );
  let last = NaN;
  return (active: number) => {
    if (active === last) return;
    last = active;
    for (const [i, item] of row.instances.entries()) {
      const start = Math.abs(i - 7.5) * 0.078;
      const t = ramp(active, start, start + 0.4);
      const move = transform(zero, [1.494 - 2.683 * t, 0, 0]);
      item.model.set(multiply(sockets[i], move));
      item.parameter = t;
    }
    row.revision++;
  };
}
