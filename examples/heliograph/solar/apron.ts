import { surface, transform, type Vec3 } from "@crystal/geometry";
import {
  across,
  amber,
  axial,
  ceramic,
  coal,
  Frame,
  frost,
  glass,
  iron,
  ivory,
  orange,
  origin,
  type Site,
  steel,
  tau,
} from "./frame.ts";

export const courts = [
  { x: -198, z: 379.5, height: 3.565 },
  { x: 183, z: 346, height: 4.5 },
];
export const gantry = { x: -198, z: 456, lift: 32 };
export const sights = [
  [241, 428],
  [125, 448],
] as const;
export const runout = 146;
export const slope = 38;

export function serviceCourts(f: Frame) {
  const scope = transit();
  for (const [x, z] of sights) f.add(scope, [x, 0, z], [0, Math.atan2(183 - x, 438 - z), 0]);
  for (const { x, z, height } of courts) {
    // One continuous driving surface. The apron paint follows the grade in metres.
    const edge = (u: number, t: number): Vec3 => [
      x + (u - 0.5) * 162,
      t === 0 ? height : 0.27,
      z + (t === 0.5 ? slope : runout * t),
    ];
    const deck = surface(1, 2, (u, v) => edge(u, 1 - v), [
      x < 0 ? 0.079 : 0.116,
      0.112,
      0.134,
      0.2,
    ]);
    for (let i = 0; i < deck.vertices.length; i += 12) {
      deck.vertices[i + 6] = deck.vertices[i] - x;
      deck.vertices[i + 7] = deck.vertices[i + 2] - z;
    }
    f.add(deck);
    for (const side of [0, 1]) {
      f.add(
        surface(
          2,
          1,
          (u, v) => {
            const [px, py, pz] = edge(side, side ? 1 - u : u);
            return [px, v === 0 ? -0.1 : py, pz];
          },
          steel,
        ),
      );
    }
    f.add(surface(1, 1, (u, v) => [x + (u - 0.5) * 162, v === 0 ? -0.1 : 0.27, z + runout], iron));
  }
}

function transit() {
  const f = new Frame();
  f.drum([0, 0.92, 0], 4.16, 1.42, iron, 3.82, 8);
  f.drum([0, 1.53, 0], 3.96, 0.44, orange, 3.86, 8);
  f.drum([0, 6.72, 0], 2.36, 1.14, steel, 2.29, 14);
  f.drum([0, 7.36, 0], 2.08, 0.57, orange, 1.95, 14);
  for (let i = 0; i < 3; i++) {
    const a = (tau * i) / 3;
    f.beam([3.12 * Math.sin(a), 1.44, 3.12 * Math.cos(a)], [0, 9.26, 0], 1.31, 0.88, ivory);
  }
  f.block([0, 9.17, 0], [3.94, 3.36, 5.97], iron, 0.48);
  f.block([0, 9.5, -1.53], [4.19, 3.25, 3.82], ivory, 0.31);
  f.drum([0, 9.32, 2.92], 1.58, 2.26, steel, 1.86, 12, axial);
  f.drum([0, 9.32, 4.05], 1.47, 0.14, glass, 1.48, 12, axial);
  f.drum([0, 9.32, 4.12], 0.58, 0.18, frost, 0.59, 12, axial);
  f.block([0, 11.05, -1.33], [2.37, 0.76, 1.13], orange);
  f.block([0, 11.49, -1.33], [1.92, 0.36, 0.89], amber);
  return f.finish();
}

function spareMirror() {
  const f = new Frame();
  f.drum([0, 0, 0], 8.64, 3.12, glass, 8.64, 48, axial);
  f.hoop(8.37, 1.08, 0, 4.1, steel, 48);
  f.hoop(9.38, 0.97, 0, 3.74, orange, 48);
  for (let i = 0; i < 16; i++) {
    const a = (tau * i) / 16;
    f.block(
      [Math.cos(a) * 9.84, Math.sin(a) * 9.84, 0],
      [1.31, 0.72, 4.35],
      i % 4 ? iron : ivory,
      0,
      [0, 0, a],
    );
  }
  for (const s of [-1, 1]) {
    f.block([s * 6.41, -9.3, 0], [3.5, 4.1, 8.57], iron, 0.28);
    f.beam([s * 6.6, -8.23, 4.13], [s * 8.93, -4.06, 2.08], 0.97, 1.25, orange);
    f.block([s * 6.41, -10.13, 4.29], [3.09, 0.56, 0.39], amber);
  }
  return f.finish();
}

export function loadingCrane(yard: Frame) {
  const f = new Frame();
  for (const s of [-1, 1]) {
    const x = s * 60;
    f.block([x, 0.43, 0], [1.72, 0.42, 73.5], iron);
    f.block([x, 0.74, 0], [0.62, 0.23, 73.43], steel);
    f.block([x, 2.09, 0], [5.32, 2.58, 36], orange, 0.32);
    f.block([x, 26.35, 0], [7, 3.11, 15.17], iron);
    for (const t of [-1, 1]) {
      f.beam([x, 3, t * 13.77], [x, 26.9, t * 3.82], 4.17, 4.13, ivory);
      const rib = x + t * 0.72;
      f.beam([rib, 2, t * 8.26], [rib, 25.61, -t * 4.5], 1.2, 1.51, steel);
      for (const j of [7, 10, 13, 16]) {
        f.drum([x + s * 2.61, 1.8, t * j], 1.17, 0.56, iron, 1.14, 10, across);
        f.drum([x + s * 2.94, 1.8, t * j], 0.68, 0.24, steel, 0.64, 8, across);
      }
      f.block([x, 4.24, t * 13.28], [4.71, 2.86, 5.15], orange);
      f.block([x, 4.23, t * 15.72], [4.82, 1.56, 0.82], iron);
      for (let j = -2; j <= 2; j++)
        f.block([x + j * 0.86, 4.22, t * 16.1], [0.48, 1.51, 0.24], ivory, 0, [0, 0, -0.36]);
      f.beam([x, 19, t * 6], [s * 49, 27, t * 4.36], 1.9, 1.88, orange);
      f.block([x, 1.67, 17.91 * t], [4.32, 1.32, 0.57], iron);
      f.block([x, 2.05, 18.23 * t], [2.82, 0.31, 0.32], amber);
    }
    const z = s * 4.9;
    f.block([0, 27.24, z], [142, 1.88, 2.04], orange);
    f.block([0, 33.7, z], [143, 1.29, 2.3], orange);
    for (let i = 0; i < 20; i++) {
      const x = i * 7 - 70;
      f.beam([x, 27, z], [x + 3.5, 34, z], 1.09, 1.12, steel);
      f.beam([x + 3.5, 34, z], [x + 7, 27, z], 1.09, 1.12, steel);
      if (i % 3 === 0) f.block([x + 3.5, 26.26, z], [3.11, 0.36, 1.03], frost);
    }
  }
  for (let i = -4; i <= 4; i++) f.block([i * 14, 33.24, 0], [1.46, 1.21, 10.27], iron);
  const x = gantry.lift;
  f.block([0, 27.48, 0], [141.21, 1.16, 9.42], iron);
  f.block([-53, 24.1, 0], [6.11, 4.87, 9.2], steel, 0.41);
  f.block([-53, 24.61, 0], [6.23, 2.86, 9.66], glass, 0.39);
  f.block([x, 33.13, 0], [16.39, 3.42, 14], iron, 0.29);
  f.block([x, 35.01, 0], [13.54, 1.64, 9.2], ivory);
  for (let i = -3; i <= 3; i++) f.block([x + i * 1.6, 35.84, 0], [0.76, 0.44, 6.69], steel);
  for (const side of [-1, 1]) {
    f.block([x, 33.32, side * 7], [13.34, 2.22, 0.44], orange);
    for (let i = -2; i <= 2; i++)
      f.block([x + i * 2.21, 33.34, side * 7.27], [0.93, 2.13, 0.27], ivory, 0, [0, 0, -0.48]);
    f.block([x + side * 6, 27, 0], [1.68, 6.3, 5.28], orange);
    f.pipe(
      [
        [x + side * 6, 25.7, 0],
        [x + side * 3.91, 19.76, 0],
      ],
      0.29,
      iron,
    );
  }
  f.add(spareMirror(), [x, 11.61, 0]);
  yard.add(f.finish(), [gantry.x, 0, gantry.z]);
}

function tug() {
  const f = new Frame();
  f.block([0, 1.15, 0], [4.19, 1.07, 9.91], iron, 0.21);
  f.block([0, 1.83, 0], [4.7, 0.64, 10.32], orange, 0.18);
  f.block([0, 2.38, 2.7], [4.24, 1.16, 4.21], ivory, 0.19);
  f.block([0, 3.31, 2.77], [3.89, 1.42, 3.87], glass, 0.13);
  f.block([0, 4.11, 2.67], [4.27, 0.37, 4.27], iron, 0.13);
  f.block([0, 2.28, -2.45], [3.93, 1.04, 4.7], steel);
  for (let i = 0; i < 8; i++) f.block([0, 2.82, -0.433 - i * 0.549], [3.27, 0.136, 0.337], coal);
  for (const s of [-1, 1]) {
    for (const z of [-3.52, -1.72, 3.46]) {
      f.drum([2.06 * s, 0.758, z], 0.758, 0.844, coal, 0.758, 12, across);
      f.drum([2.49 * s, 0.758, z], 0.481, 0.18, steel, 0.442, 8, across);
    }
    f.block([1.52 * s, 1.52, 5.04], [0.783, 0.496, 0.629], frost);
    f.block([1.964 * s, 3.62, 1.16], [0.164, 1.527, 0.43], ivory);
    f.block([1.86 * s, 3.46, 4.64], [0.196, 1.431, 0.201], ivory);
    f.drum([1.65 * s, 4.31, 1.32], 0.207, 0.58, amber, 0.191, 6);
  }
  return f.finish();
}
function dewarRack() {
  const f = new Frame();
  f.block([0, 0.43, 0], [9.39, 0.83, 5.2], iron);
  for (const x of [-3.16, 0, 3.16]) {
    f.drum([x, 2.93, 0], 1.49, 4.27, ivory, 1.49, 12);
    f.drum([x, 4.16, 0], 1.55, 0.92, orange, 1.55, 12);
    f.drum([x, 5.23, 0], 1.42, 0.56, ceramic, 0.64, 12);
    f.drum([x, 5.55, 0], 0.44, 0.32, steel, 0.41, 8);
  }
  for (const s of [-1, 1]) {
    for (const y of [2.46, 5.88]) f.block([0, y, s * 2.28], [9.92, 0.42, 0.36], steel);
    for (const x of [-4.7, 4.7]) f.block([x, 3.21, s * 2.28], [0.47, 6.34, 0.44], iron);
  }
  return f.finish();
}
export function apron(site: Site) {
  const spot = (x: number, z: number, turn = 0) =>
    transform([origin[0] + x, 183.565, origin[2] + z], [0, turn, 0]);
  site.add(tug(), [
    spot(-267, 357, 0.22),
    spot(-246, 368, -0.31),
    spot(-183, 344),
    spot(-124, 361, -0.28),
  ]);
  site.add(dewarRack(), [
    spot(-280, 347),
    spot(-221, 346),
    spot(-221, 355),
    spot(-163, 358),
    spot(-144, 343),
  ]);
}
