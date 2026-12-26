import type { Color, Vec3 } from "@crystal/geometry";
import { sign } from "../quarry/sign.ts";
import { coal, Frame, iron, ivory, orange, steel } from "../solar/frame.ts";
import { mount, type Port, signs } from "./site.ts";

export const cargoHeight = 2.591;
export const freight = [
  [33.417, -63.58, 4, 2],
  [44.6, -63.58, 4, 3],
  [64.732, -63.58, 2, 1],
  [22.33, -54.17, 3, 1],
  [38.6, -55.13, 5, 2],
  [53.121, -55.13, 3, 1],
  [23.29, -39.28, 2, 2],
  [35.44, -39.28, 4, 1],
  [48.17, -39.28, 4, 2],
  [22.513, -28.86, 3, 1],
  [37.52, -28.86, 3, 2],
  [64.632, -28.86, 3, 2],
  [42.77, -20.48, 3, 1],
  [57.69, -20.48, 4, 1],
] as const;

export const marine: Vec3 = [0.074, 0.359, 0.393];
const tints: Vec3[] = [
  marine,
  [0.78, 0.678, 0.537],
  [0.621, 0.116, 0.037],
  [0.213, 0.255, 0.269],
  [0.794, 0.383, 0.067],
  [0.463, 0.581, 0.582],
];
const paint: Color = [0.832, 0.784, 0.691, 0.981];
export function container() {
  const d = new Frame();
  d.block([0, 1.299, 0], [2.309, 2.452, 5.877], paint);
  for (const s of signs) {
    for (const h of [0.102, 2.492]) {
      d.block([1.159 * s, h, 0], [0.113, 0.191, 6.027], paint);
      d.block([0, h, 2.944 * s], [2.427, 0.191, 0.142], paint);
    }
    for (const side of signs) {
      d.block([1.144 * s, 1.291, side * 2.941], [0.151, 2.583, 0.161], paint);
      d.block([0.55 * s, 1.314, side * 2.953], [1.059, 2.12, 0.047], steel);
      for (const u of [0.161, 0.936]) {
        d.block([u * s, 1.293, side * 2.996], [0.03, 2.331, 0.052], iron);
        for (const h of [0.419, 1.153, 2.237])
          d.block([u * s, h, side * 3.016], [0.163, 0.071, 0.053], ivory);
      }
      for (const h of [0.089, 2.496]) {
        d.block([1.126 * s, h, side * 2.946], [0.193, 0.178, 0.186], iron);
        d.block([1.132 * s, h, side * 3.047], [0.081, 0.059, 0.029], coal);
      }
    }
    for (let i = 0; i < 16; i++)
      d.block([s * 1.162, 1.265, -2.628 + i * 0.35], [0.093, 2.31, 0.175], paint);
    d.block([s * 1.206, 1.917, s * 2.306], [0.032, 0.39, 0.731], ivory);
    d.block([s * 1.234, 1.904, s * 2.452], [0.033, 0.236, 0.29], iron);
    d.block([s * 1.222, 0.519, -s * 2.399], [0.019, 0.147, 0.561], orange);
  }
  const mesh = d.finish();
  // Packing local metres into both coordinates lets the suspended load carry its wear.
  const v = mesh.vertices;
  for (let i = 0; i < v.length; i += 12) {
    v[i + 6] = Math.abs(v[i + 3]) > 0.71 ? v[i + 2] : v[i];
    v[i + 7] = Math.abs(v[i + 4]) > 0.71 ? v[i + 2] : v[i + 1];
  }
  return mesh;
}
export function exportMarks() {
  const d = new Frame();
  for (const s of signs) {
    const rot = (s * Math.PI) / 2;
    d.add(sign("HR", 0.84, ivory), [s * 1.23, 1.354, -s * 1.077], [0, rot, 0]);
    for (let i = 0; i < 3; i++)
      d.block(
        [s * 1.232, 1.355, s * (0.343 + i * 0.33)],
        [0.035, 0.989, 0.138],
        ivory,
        0,
        [-0.249, 0, 0],
      );
  }
  return d.finish();
}
export function cargo(port: Port) {
  const units = freight.flatMap(([x, z, n, m], block) =>
    Array.from({ length: n * m }, (_, i) => ({
      ...mount(x + (i % n) * 2.763, Math.floor(i / n) * cargoHeight - 0.126, z),
      tint: tints[(i * 5 + block * 2 + Math.floor(i / 5)) % tints.length],
    })),
  );
  const distant = new Frame();
  distant.block([0, 1.297, 0], [2.417, 2.589, 6.024], paint);
  port.add(distant.finish(), units, { beyond: 437, range: 5090, variant: 1604 });
  port.add(container(), units, { range: 437, variant: 1604 });
  port.add(
    exportMarks(),
    units.filter(({ tint }, i) => i % 3 !== 1 && tint[1] < 0.61).map(({ model }) => ({ model })),
    { range: 373, shadow: false },
  );
}
