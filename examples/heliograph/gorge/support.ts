import {
  amber,
  concrete,
  enamel,
  Frame,
  halfSpan,
  iron,
  ivory,
  mount,
  orange,
  sides,
  steel,
  type Yard,
} from "./alignment.ts";

function blade(f: Frame, sign: number, side: number, ground: number) {
  const x = halfSpan * sign;
  const outward = side * 48;
  const floor = Math.min(ground, 335);
  f.hull(
    [
      [floor - 52, x, outward, 39, 31],
      [floor + 3, x, outward, 39, 31],
      [floor + 27, x, outward, 31, 24],
      [360, x, side * 43, 19, 14],
      [418, x, side * 39, 22, 16],
    ],
    concrete,
  );
  f.hull(
    [
      [414, x, side * 39, 23, 17],
      [432, x, side * 38, 25, 19],
      [440, x, side * 38, 24, 18],
    ],
    iron,
  );
  f.block([x, 438, side * 38], [52, 4, 39], orange, 0.8);
  f.hull(
    [
      [439, x, side * 39, 19, 11],
      [535, x, side * 38, 14, 10],
      [607, x, side * 31, 12, 10],
      [mount - 9, x, side * 30, 11, 9],
    ],
    enamel,
  );
  f.hull(
    [
      [444, x, side * 49, 19, 3],
      [535, x, side * 47, 14, 3],
      [607, x, side * 40, 12, 3],
      [650, x, side * 40, 12, 3],
    ],
    ivory,
  );
  f.block([x, mount - 16, side * 30], [28, 23, 21], iron, 1.72);
  f.block([x, mount - 8, side * 30], [33, 7, 23], orange, 1.8);
  f.block([x, mount + 1, side * 30], [24, 11, 17], ivory, 1.36);
  f.block([x, mount + 8, side * 30], [18, 3, 14], amber, 0.62);
}

export function towers(yard: Yard) {
  const f = new Frame();
  for (const sign of sides) {
    const x = halfSpan * sign;
    for (const side of sides) blade(f, sign, side, yard.ground(x, side * 48));
    for (const h of [334, 421]) {
      f.block([x, h, 0], [26, h === 334 ? 21 : 30, 83], concrete);
      f.block([x, h + 9, 0], [29, 4.1, 81], steel);
    }
    f.block([x, 656, 0], [19, 23, 71], enamel);
    f.block([x, 664, 0], [23, 5, 65], ivory);
    for (const k of sides) {
      f.beam([x, 598, 29 * k], [x, 650, -26 * k], 9, 10, enamel);
      f.beam([x, 339, 26 * k], [x, 418, -26 * k], 14, 11, concrete);
    }
  }
  yard.add(f.finish());
}
