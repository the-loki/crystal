import { transform } from "@crystal/geometry";
import {
  across,
  amber,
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
} from "./frame.ts";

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
