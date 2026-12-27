import {
  concrete,
  enamel,
  Frame,
  halfDeck,
  iron,
  ivory,
  marine,
  model,
  road,
  roadHeight,
  sides,
  steel,
  type Yard,
} from "./alignment.ts";

export function crossing(yard: Yard) {
  const f = new Frame(),
    h = roadHeight;
  f.block([0, h - 2.7, 0], [2 * halfDeck, 4, 48], concrete);
  f.block([0, h - 0.37, 0], [2 * halfDeck - 1, 0.74, 46.54], road);
  f.block([0, h - 29, 0], [2 * halfDeck, 4, 41], steel);
  for (const side of sides) {
    f.block([0, h - 5, side * 23.4], [2 * halfDeck - 2, 5, 4.82], enamel);
    f.block([0, h - 29, side * 21], [2 * halfDeck - 2, 6, 4.4], enamel);
    f.block([0, h - 0.55, side * 23.69], [2 * halfDeck - 1.5, 1.89, 1.98], ivory);
    f.block([0, h - 32, side * 8], [2 * halfDeck - 1, 2.7, 3.4], iron);
  }
  yard.add(f.finish());
  const truss = new Frame();
  for (const side of sides) {
    truss.block([0, -11.31, side * 9], [0.6, 13.51, 0.6], iron);
    truss.block([0, -17.12, side * 9], [1.17, 1.5, 1.22], ivory);
    truss.beam([-16, -29, side * 21], [-0.1, -4.63, side * 23.4], 2.41, 2.03, marine);
    truss.beam([0, -4.63, side * 23.4], [15.9, -29, side * 21], 2.41, 2.03, marine);
    truss.beam([0, -29, side * 21], [0, -4, side * 23.4], 1.72, 1.4, steel);
    truss.block([0, -6, side * 23.51], [4.57, 4.8, 5.43], iron);
  }
  truss.block([0, -30, 0], [4.1, 3.5, 45], enamel);
  const points = Array.from({ length: 48 }, (_, i) => model((i - 23.5) * 32, h));
  yard.add(truss.finish(), points);
}
