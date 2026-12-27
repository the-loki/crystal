import {
  amber,
  concrete,
  enamel,
  Frame,
  halfDeck,
  iron,
  ivory,
  model,
  orange,
  roadHeight,
  sides,
  signal,
  steel,
  type Yard,
} from "./alignment.ts";

export const railLevel = 455.81;
export const railway = 9;
function permanentWay(f: Frame, z: number) {
  const bed = 455;
  f.block([0, 464.106, z], [2 * halfDeck, 0.171, 0.187], steel);
  f.block([0, bed + 0.164, z], [2 * halfDeck - 2, 0.34, 7.4], [0.16, 0.15, 0.122, 0.2]);
  for (const k of sides) {
    const v = z + k * 1.38;
    f.block([0, bed + 0.44, v], [2 * halfDeck, 0.23, 0.47], iron);
    f.block([0, bed + 0.64, v], [2 * halfDeck - 1, 0.28, 0.16], steel);
    f.block([0, railLevel - 0.079, v], [2 * halfDeck, 0.158, 0.33], ivory);
    f.block([0, bed + 0.74, z + k * 5.1], [2 * halfDeck - 3, 1.58, 1.63], concrete);
    f.block([0, bed + 1.63, z + k * 5.1], [2 * halfDeck, 0.23, 1.17], enamel);
  }
}
function railings(f: Frame, side: number) {
  const v = side * 22.41;
  f.block([0, 482.6, v], [2 * halfDeck, 1.46, 1.18], concrete);
  f.block([0, 483.51, v], [2 * halfDeck - 1, 0.37, 1.24], enamel);
  f.block([0, 484.34, v], [2 * halfDeck, 0.29, 0.47], ivory);
  for (const y of [457.7, 458.6]) {
    f.block([0, y, side * 18.73], [2 * halfDeck, 0.183, 0.2], orange);
  }
  f.block([0, 478.2, side * 26.2], [2 * halfDeck, 1.34, 2.41], iron);
  f.block([0, 478.8, side * 26.8], [2 * halfDeck - 3, 0.47, 2.63], signal);
}

function lamppost() {
  const f = new Frame();
  f.block([0, 1.65, 0], [1.23, 3.34, 1.34], iron);
  f.block([0, 2.68, 0], [1.31, 0.72, 1.52], orange);
  f.block([0, 6.4, 0], [0.51, 9.02, 0.44], steel);
  f.beam([0, 10.6, 0], [0, 12.2, -2.18], 0.4, 0.44, steel);
  f.block([0, 12.17, -3.09], [0.91, 0.49, 2.78], iron);
  f.block([0, 11.89, -3.34], [0.72, 0.15, 2.13], amber);
  for (let j = -2; j <= 2; j++) {
    const x = j * 8;
    f.block([x, 1.94, 0], [0.27, 1.02, 0.37], enamel);
    f.block([x, 1.36, -0.59], [0.86, 0.61, 0.41], j ? ivory : orange);
    f.block([x, -25.37, -3.76], [0.23, 2.24, 0.23], steel);
  }
  return f.finish();
}

export function lanes(yard: Yard) {
  const f = new Frame(),
    points = [];
  f.block([0, roadHeight + 0.62, 0], [2 * halfDeck, 1.43, 1.95], concrete);
  f.block([0, roadHeight + 1.44, 0], [2 * halfDeck - 2, 0.41, 1.58], iron);
  f.block([0, roadHeight + 1.72, 0], [2 * halfDeck - 3, 0.21, 1.54], orange);
  for (const side of sides) {
    permanentWay(f, side * railway);
    railings(f, side);
    for (let j = -18; j <= 18; j++)
      points.push(model(j * 40, roadHeight, side * 22.48, side < 0 ? Math.PI : 0));
  }
  yard.add(f.finish());
  yard.add(lamppost(), points, 1700, 3600);
}
