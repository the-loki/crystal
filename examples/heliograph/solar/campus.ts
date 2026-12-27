import { surface, transform, type Vec3 } from "@crystal/geometry";
import { loadingCrane, serviceCourts } from "./apron.ts";
import {
  amber,
  ceramic,
  coal,
  concrete,
  Frame,
  frost,
  glass,
  iron,
  ivory,
  orange,
  origin,
  type Site,
  steel,
  windowpane,
} from "./frame.ts";

const ribbed = [0.163, 0.194, 0.198, 0.3] as const;
function hangar() {
  const f = new Frame();
  f.block([0, 1.43, 16], [195, 4.27, 183], concrete);
  f.block([0, 18, 0], [174, 34, 116], iron);
  const arch = (x: number) => 34 + 16.22 * (1 - (x * x) / 8464);
  f.add(
    surface(
      32,
      1,
      (u, v) => {
        const x = (2 * u - 1) * 92;
        return [x, arch(x), 66 - 132 * v];
      },
      ceramic,
    ),
  );
  for (const s of [-1, 1]) {
    f.add(
      surface(
        32,
        1,
        (u, v) => {
          const x = s * (2 * u - 1) * 92;
          return [x, 30 + v * (arch(x) - 30), s * 62];
        },
        ribbed,
      ),
    );
    f.block([s * 87, 23, 0], [14, 26, 127], ceramic);
    f.block([s * 93, 24, 0], [3.4, 11, 117], windowpane);
    f.block([0, 32.4, s * 64], [182, 4.61, 5.2], steel);
  }
  const ribs = new Frame();
  for (let i = -10; i < 10; i++) {
    const p = (step: number): Vec3 => [step * 9.17, arch(step * 9.17) + 0.431, 0];
    ribs.beam(p(i), p(i + 1), 1.1, 1.33, steel);
  }
  const section = ribs.finish();
  for (let j = -5; j <= 5; j++) f.add(section, [0, 0, j * 12.77]);
  for (let i = -4; i <= 4; i++) {
    const x = i * 19;
    f.block([x, arch(x) + 0.44, 0], [6, 1.21, 106], i % 3 ? glass : orange, 0, [
      0,
      0,
      Math.atan((-32.44 * x) / 8464),
    ]);
  }
  for (let i = -1; i <= 1; i++) {
    const x = 56 * i;
    f.block([x, 16.9, 58.83], [51.6, 27, 4.7], coal);
    f.block([x, 15.36, 61.09], [45, 23.6, 3.67], ribbed);
    f.block([x, 15.36, 63.13], [0.58, 23.24, 0.7], iron);
    f.block([x, 20.14, 63.23], [39.31, 2.35, 0.8], windowpane);
    f.block([x, 28.1, 64.57], [49, 2.43, 10], orange);
    f.block([x, 26.89, 67.16], [41, 1.17, 3.12], amber);
    for (const s of [-1, 1]) {
      f.block([x + s * 24, 16.31, 63.76], [3, 25.93, 7], steel);
      f.block([x + s * 16, 3.65, 87], [0.68, 0.36, 37], ivory);
    }
  }
  for (const s of [-1, 1])
    for (let j = -4; j <= 4; j++) {
      const z = j * 14;
      f.block([s * 93, 16, z], [6, 31, 3.14], steel);
      f.beam([s * 94, 26, z], [s * 83, 3, z], 2.31, 2.41, orange);
    }
  return f.finish();
}
function laboratories() {
  const f = new Frame();
  f.block([0, 2, 0], [191, 5, 136], concrete);
  f.block([0, 20, 0], [173, 34, 120], ribbed);
  for (const sign of [-1, 1]) {
    for (let j = -3; j <= 3; j++) {
      const x = j * 23;
      f.block([x, 21, sign * 60], [17, 33, 8], j === 2 ? orange : ceramic);
      f.block([x, 12, sign * 65], [11, 16, 4], iron);
      f.block([x, 15, sign * 67.1], [9.6, 3.2, 0.73], windowpane);
      for (let i = 0; i < 4; i++) f.block([x, 23 + 3.14 * i, sign * 65], [14, 0.76, 3.64], steel);
    }
  }
  for (const side of [-1, 1]) {
    f.block([side * 87, 26, 0], [9, 14, 110], windowpane);
    f.block([side * 91, 34, 0], [5.1, 2.33, 116], iron);
  }
  // Three staggered galleries overlook the landing pad.
  for (let j = 0; j < 3; j++) {
    const x = j * 11 - 18,
      z = j * -8 + 3,
      w = 158 - j * 21,
      d = 99 - j * 13,
      y = 41 + j * 10;
    f.block([x, y, z], [w, 11, d], windowpane, 1.27);
    f.block([x, y + 5, z], [w + 8, 2.31, d + 9], ivory, 1.13);
    f.block([x, y - 4, z], [w + 6, 1.48, d + 7], iron);
    for (let k = 0; k < 11; k++) {
      const u = x + w * (k / 10 - 0.5);
      f.block([u, y, z + d * 0.5], [1.37, 8, 3], k % 5 ? steel : orange);
    }
  }
  f.block([42, 71, -24], [31, 14, 41], iron);
  f.block([42, 74, -24], [34, 6, 43], windowpane);
  f.block([42, 78, -24], [36, 2.3, 46], ceramic);
  f.drum([45, 87, -24], 1.27, 19, steel, 1.11, 8);
  f.drum([45, 97, -24], 1.98, 2.37, frost, 1.86, 8);
  for (let i = 0; i < 6; i++) {
    const x = -45 + 11 * i;
    f.block([x, 69, -17], [9, 5, 52], steel);
    for (const z of [-31, -15, 1]) {
      f.block([x, 71.43, z], [7, 1.1, 11.12], coal);
    }
  }
  return f.finish();
}
function transfer(f: Frame) {
  f.block([304, 54, 287], [112, 9.8, 21], glass);
  for (const y of [48, 60]) f.block([304, y, 287], [118, 3.11, 25], ceramic);
  for (const s of [-1, 1]) {
    const z = 287 + 11 * s;
    for (let i = 0; i < 10; i++) {
      const x = 248 + i * 11;
      f.block([x, 54, z], [1.1, 13, 2.92], steel);
      f.beam([x, 48, z], [x + 11, 60, z], 1.64, 1.36, i % 4 ? iron : orange);
      f.block([x + 2.7, 48, z + 1.69 * s], [3.37, 0.69, 0.73], amber);
    }
  }
  for (const x of [285, 337]) {
    f.block([x, 24, 287], [5.41, 48, 12.31], concrete);
    for (const s of [-1, 1]) f.beam([x, 34, 287], [x + s * 12, 46, 287], 9, 2.37, iron);
  }
}

export function campus(site: Site) {
  const at = (x: number, z: number) => transform([origin[0] + x, 180, origin[2] + z]);
  site.add(hangar(), [at(-198, 272)]);
  site.add(laboratories(), [at(183, 278)]);
  const link = new Frame();
  transfer(link);
  serviceCourts(link);
  loadingCrane(link);
  site.add(link.finish());
}
