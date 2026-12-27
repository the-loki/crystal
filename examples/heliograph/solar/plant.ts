import { lathe, transform, type Vec3 } from "@crystal/geometry";
import { receiver } from "./field.ts";
import {
  amber,
  ceramic,
  concrete,
  Frame,
  iron,
  ivory,
  orange,
  type Site,
  steel,
  tau,
  windowpane,
} from "./frame.ts";

function reservoir() {
  const f = new Frame();
  f.drum([0, 2, 0], 35, 5.4, concrete, 34, 24);
  f.drum([0, 19, 0], 29, 34, ceramic, 29, 32);
  f.add(
    lathe(
      [
        [29.31, 35],
        [29.31, 37],
        [27, 39],
        [11, 41.78],
        [3, 42.71],
        [0, 42.71],
      ],
      32,
      ivory,
    ),
  );
  for (const h of [6, 23, 31, 36]) {
    f.drum([0, h, 0], 30.14, h === 31 ? 4.74 : 1.42, h === 31 ? orange : iron, 30.14, 32);
  }
  for (let i = 0; i < 16; i++) {
    const a = (tau * i) / 16;
    const x = Math.sin(a),
      z = Math.cos(a);
    f.pipe(
      [
        [29 * x, 36, 29 * z],
        [27 * x, 39, 27 * z],
        [8 * x, 42.46, 8 * z],
      ],
      0.58,
      steel,
      4,
    );
    f.block([29 * x, 18, 29 * z], [0.83, 27, 1.69], steel, 0, [0, a, 0]);
    if (i % 4 === 0) f.drum([8 * x, 44, 8 * z], 2.49, 3.84, iron, 2.46, 8);
  }
  f.drum([0, 44, 0], 4.76, 5.81, ivory, 4.48, 12);
  f.drum([0, 47, 0], 5.14, 0.91, amber, 5.12, 12);
  return f.finish();
}
function turbine(f: Frame) {
  f.block([110, 2, 0], [121, 4.93, 151], concrete);
  f.block([110, 17, 0], [108, 32, 126], iron);
  f.block([116, 35, 0], [77, 23, 119], ceramic);
  f.block([116, 42, 0], [80, 7, 121], windowpane);
  f.block([116, 47, 0], [84, 4, 125], ivory);
  for (let j = -4; j <= 4; j++) {
    const z = 13.3 * j;
    f.block([67, 27, z], [14, 50, 9.92], j % 4 ? steel : orange);
    f.block([123, 50, z], [75, 3.47, 8.83], steel);
    f.block([122, 53, z], [61, 3.12, 5.34], iron);
    f.block([160, 24, z], [6.19, 43, 4.4], j % 4 ? ivory : orange);
  }
  for (const s of [-1, 1]) {
    f.block([113, 23, s * 64], [91, 11, 6.4], windowpane);
    f.block([112, 33, s * 64], [105, 2.71, 9.13], orange);
  }
}
function returnLines(f: Frame) {
  for (let i = 0; i < 4; i++) {
    const x = 45 + 6 * i,
      h = 8.7 + i * 3.26;
    const a: Vec3 = [x, h, 150.1];
    f.pipe(
      [
        [x, 2, 22],
        [x, h, 29],
        a,
        [x + 8, h, 158],
        [x + 43, h, 158],
        [x + 47, h, 154],
        [x + 47, 7, 122],
      ],
      2.167,
      i % 3 ? steel : orange,
      8,
    );
    f.pipe(
      [
        [x, h + 2, 99],
        [x - 12, h + 2, 111],
        [20, h + 2, 111],
        [5, h, 122],
        [5, 13, 154],
      ],
      1.62,
      i === 2 ? orange : iron,
      6,
    );
    if (i % 2 === 0)
      f.pipe(
        [
          [98, h + 7, 155],
          [88, h, 169],
          [88, h, 226],
          [104, h, 242],
          [114, 6, 242],
        ],
        2.41,
        steel,
        8,
      );
  }
  for (let i = 0; i < 5; i++) {
    const z = 47 + 25 * i;
    f.block([54, 5, z], [31, 11.6, 3], iron);
    f.block([54, 12, z], [34, 3.81, 4.29], ceramic);
  }
}
export function plant(site: Site) {
  const [x, , z] = receiver;
  const f = new Frame();
  turbine(f);
  returnLines(f);
  f.block([48, 1.2, 184], [169, 3.4, 190], concrete);
  site.add(f.finish(), [transform([x, 180, z])]);
  site.add(
    reservoir(),
    [
      [8, 151],
      [11, 230],
      [88, 132],
      [95, 219],
    ].map(([u, v]) => transform([x + u, 180, z + v])),
  );
}
