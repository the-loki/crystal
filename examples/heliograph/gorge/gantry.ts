import {
  amber,
  axial,
  coal,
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
  type Yard,
} from "./alignment.ts";

function cap(f: Frame) {
  f.hull(
    [
      [637, 0, 31, 13, 10.46],
      [648, 0, 32, 16, 12.31],
      [671, 0, 32, 15, 12.47],
      [683, 0, 32, 12, 11],
    ],
    iron,
  );
  f.block([0, 668, 32], [36, 5, 26.8], marine, 1.2);
  f.block([0, 686, 31], [41, 12, 26], enamel, 2.43);
  f.block([0, 680, 32], [44, 4.5, 27], orange, 0.83);
  f.drum([0, 691, 31], 9.18, 21, iron, 9.18, 24, axial);
  f.block([0, 699, 32], [28, 5.12, 20], ivory, 1.1);
  f.block([0, 701, 32], [31, 1.75, 23], iron);
  f.block([0, 704, 32], [22, 5.1, 18], enamel, 0.82);
  f.block([0, 706, 32], [23, 2.1, 18.9], signal);
  f.drum([0, 714, 32], 2.21, 15, steel, 1.12, 8);
  f.drum([0, 727, 32], 0.76, 19, orange, 0.47, 6);
  f.drum([0, 737, 32], 0.89, 2.1, amber, 0.89, 8);
  for (const sign of sides) {
    f.beam([6 * sign, 707, 32], [0, 717, 32], 1.13, 1.12, ivory);
    f.block([0, 714 + sign * 4, 32], [14, 0.9, 1.4], steel);
  }
}

function trim(f: Frame) {
  for (const s of sides) {
    f.block([s * 15, 674, 32], [3.8, 5.4, 18], windowpane);
    for (let i = 0; i < 6; i++) f.block([s * 16.6, 674, 24 + i * 3.2], [1.17, 7, 0.47], ivory);
    for (const h of [668, 680, 701]) {
      const x = s * (h === 668 ? 18.1 : h === 680 ? 22.15 : 15.62);
      f.block([x, h + 3, 32], [0.26, 0.29, 26], ivory);
      for (let j = -4; j <= 4; j++)
        f.block([x, h + 1.41, 32 + j * 3.06], [0.23, 3.35, 0.23], signal);
    }
    f.block([s * 18.63, 686, 31], [5.4, 3.61, 22], orange);
    f.block([s * 19.2, 683, 31], [4.14, 1.7, 18], iron);
    for (let j = 0; j < 4; j++) f.block([s * (5.3 + 3 * j), 687 - j, 42.32], [1.67, 4, 3.5], steel);
    f.block([s * 6.4, 705, 41], [3.2, 1.4, 1.43], amber);
  }
  for (const [r, h, z] of [
    [8.49, 2.15, 42],
    [6.91, 1.26, 43.5],
    [5.48, 1.32, 44.2],
    [3.69, 2.18, 44.76],
  ]) {
    f.drum([0, 691, z], r, h, r > 7 ? ivory : r > 6 ? orange : r > 4 ? steel : coal, r, 20, axial);
  }
  for (let j = 0; j < 10; j++) {
    const a = (Math.PI * j) / 5;
    f.drum(
      [6.88 * Math.sin(a), 691 + 6.88 * Math.cos(a), 44.38],
      0.572,
      1.31,
      iron,
      0.51,
      6,
      axial,
    );
  }
}

function buttress(f: Frame) {
  f.hull(
    [
      [417, 0, 56, 25, 3.71],
      [454, 0, 56, 22, 3.42],
      [533, 0, 52, 17, 3.36],
      [602, 0, 44, 12, 3.51],
      [643, 0, 44, 11, 3.1],
    ],
    marine,
  );
  f.hull(
    [
      [431, 0, 60, 21, 2.11],
      [477, 0, 59, 12, 2.82],
      [527, 0, 55, 7, 2.38],
      [589, 0, 48, 4, 2.04],
    ],
    enamel,
  );
  f.hull(
    [
      [433, 0, 62, 8, 1.56],
      [472, 0, 61.5, 3, 1.32],
      [540, 0, 55, 1.24, 1.62],
    ],
    orange,
  );
  for (const s of sides) {
    f.beam([s * 22, 446, 58], [s * 15.8, 535, 54], 3.23, 4.35, ivory);
    f.beam([s * 15.8, 534, 54], [s * 11, 602, 46], 3.23, 4.35, ivory);
    f.beam([s * 11, 602, 46], [s * 11, 649, 46], 3.23, 4.35, ivory);
    f.beam([s * 15, 534, 51], [s * 23.1, 510, 49], 2.9, 5.13, iron);
    f.beam([s * 22.9, 510, 49], [s * 23.2, 445, 42], 2.91, 4.31, steel);
    f.beam([s * 17, 526, 52], [s * 15, 546, 51], 2.18, 5.13, orange);
    f.beam([s * 20, 494, 58], [s * 21, 507, 57], 1.09, 1.02, amber);
  }
  for (let j = 0; j < 4; j++) {
    const h = 452 + j * 59,
      z = 61 - j * 4.85;
    f.block([0, h, z], [47 - j * 5, 3.3, 6.3], iron);
    f.block([0, h + 1.86, z + 0.42], [49 - j * 5, 1.12, 6.41], ivory);
    f.block([0, h - 0.71, z + 3.34], [27 - j * 4, 1.89, 1.14], j === 0 || j === 3 ? orange : steel);
  }
  for (let j = 0; j < 6; j++) {
    const h = 596 + j * 6.82;
    f.block([0, h, 47.2], [16.21, 4.25, 3.21], iron);
    f.block([0, h - 0.86, 49.51], [16.01, 1.36, 3.17], steel, 0.31);
  }
  f.block([0, 648, 46], [29, 11, 8.11], orange, 0.62);
  f.block([0, 647, 49], [21, 6.31, 5.33], coal);
  f.block([0, 646, 51.4], [18, 1.63, 1.7], amber);
}

export function gantry(yard: Yard) {
  const shafts = sides.flatMap((k) =>
    sides.map((s) => model(k * halfSpan, 0, 0, s < 0 ? Math.PI : 0)),
  );
  const frame = new Frame(),
    detail = new Frame();
  cap(frame);
  buttress(frame);
  trim(detail);
  yard.add(frame.finish(), shafts);
  yard.add(detail.finish(), shafts, 1700, 4100);
}
