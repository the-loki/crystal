import {
  amber,
  coal,
  concrete,
  enamel,
  Frame,
  iron,
  ivory,
  model,
  orange,
  sides,
  signal,
  steel,
  type Yard,
} from "./alignment.ts";

function abutment(f: Frame) {
  f.hull(
    [
      [303, 789, 0, 85, 40],
      [404, 791, 0, 84, 38],
      [431, 797, 0, 70, 34],
      [449, 799, 0, 66, 31],
    ],
    concrete,
  );
  for (const s of sides) {
    f.hull(
      [
        [321, 745, 43 * s, 32, 15],
        [380, 755, 43 * s, 39, 13],
        [451, 771, 42 * s, 51, 9],
      ],
      concrete,
    );
    f.block([804, 478, 25 * s], [140, 57, 5.4], concrete);
    f.block([772, 476, 20.65 * s], [64, 41, 3.48], iron);
    f.block([746, 477, 20.41 * s], [8.12, 43, 3.86], enamel);
    f.block([819, 487, 17 * s], [92, 36, 4.14], concrete);
  }
  f.block([777, 452, 0], [60, 34, 2.4], iron);
  f.block([782, 486, 0], [32, 29, 44], coal);
  f.block([789, 460, 0], [41, 23, 44], coal);
  f.block([792, 498, 0], [118, 5.53, 53], iron);
  f.block([815, 503, 0], [157, 7.66, 64], concrete);
  f.block([768, 472, 0], [68, 4.38, 41], iron);
  f.block([758, 483, 0], [78, 27, 2.52], enamel);
}

function arch(f: Frame, y: number) {
  for (const s of sides) {
    for (const z of [1.5, 18.67]) {
      f.block([740, y - 8, s * z], [3.2, 17, 1.33], steel);
      f.block([738, y - 8, s * z], [1.38, 14, 0.52], signal);
      for (let j = 0; j < 5; j++)
        f.block([737.19, y - 12 + j * 2.31, s * z], [0.42, 1.02, 0.59], iron);
    }
    f.block([739.68, y, 10 * s], [6.6, 2.77, 21], enamel);
    f.block([735.87, y - 0.33, 10 * s], [2.17, 1.69, 19], steel);
    f.block([734.69, y - 0.4, 10 * s], [0.32, 0.83, 12], amber);
    for (const z of [1.84, 18.4]) {
      f.beam([739, y - 6.43, s * z], [739, y, 10 * s], 4, 1.66, iron);
      f.beam([736.84, y - 6.61, s * z], [736.84, y, 10 * s], 0.69, 1.35, ivory);
    }
    for (let j = 0; j < 5; j++) {
      const u = 742 + 5.2 * j;
      f.block([u, y - 0.8, 10 * s], [0.48, 2.31, 6.45], j > 2 ? iron : amber);
    }
  }
}

function gallery(f: Frame) {
  f.block([754, 510, 0], [34, 8, 67], enamel);
  f.block([754, 516, 0], [35, 5, 68], concrete);
  f.block([754, 518, 0], [21, 25, 63], iron, 2);
  for (let j = -4; j <= 4; j++) {
    const z = j * 6.4;
    f.block([743, 519, z], [6, 21, 5.62], steel, 0.42);
    f.block([739, 520, z], [2.51, 13, 4.33], coal);
    for (let i = 0; i < 5; i++) f.block([737.46, 515 + i * 2.5, z], [1.5, 0.82, 4.78], enamel);
    f.block([738, 510, z], [3.8, 5.8, 6.07], j % 2 ? ivory : orange);
  }
  f.block([763, 523, 0], [22, 16, 66], enamel, 2);
  for (const s of sides) {
    f.block([828, 510, 33 * s], [124, 12, 7], steel);
    f.block([751, 514, 35 * s], [28, 35, 7.8], concrete, 1);
    f.block([737, 518, 35 * s], [7.42, 19, 8.31], orange, 0.74);
    f.block([746, 532, 35 * s], [33, 2.43, 11.34], iron);
    f.drum([741, 536, 35 * s], 0.91, 6.44, steel);
    f.drum([741, 539, 35 * s], 1.43, 1.71, amber);
  }
}

export function portals(yard: Yard) {
  const f = new Frame();
  abutment(f);
  arch(f, 496);
  arch(f, 471);
  gallery(f);
  yard.add(f.finish(), [model(), model(0, 0, 0, Math.PI)]);
}
