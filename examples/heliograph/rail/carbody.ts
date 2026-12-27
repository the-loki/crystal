import { type Color, surface, type Vec3 } from "@crystal/geometry";
import {
  axial,
  chalk,
  Frame,
  glass,
  ink,
  iron,
  oxblood,
  saffron,
  sides,
  steel,
  wine,
  zinc,
} from "./paint.ts";

// Each horizontal ring carries its own fore/aft limits and chamfer. Continue
// the profile inwards to make open hoppers without overlapping their skins.
type Ring = [y: number, halfWidth: number, rear: number, nose: number, chamfer: number];

function panel(f: Frame, profile: Ring[], colors: Color[]) {
  const rings = profile.map(
    ([y, w, b, a, t]) =>
      [
        [-w + t, y, a],
        [w - t, y, a],
        [w, y, a - t],
        [w, y, b + t],
        [w - t, y, b],
        [t - w, y, b],
        [-w, y, b + t],
        [-w, y, a - t],
      ] as Vec3[],
  );
  for (let i = 0; i < 8; i++) {
    const next = (i + 1) % 8;
    for (let j = 0; j < rings.length - 1; j++) {
      f.add(surface(1, 1, (u, v) => rings[j + v][u ? next : i], colors[j]));
    }
    for (const k of [0, rings.length - 1]) {
      const [y, , b, a] = profile[k];
      f.add(
        surface(
          1,
          1,
          (u, v) => (v ? [0, y, (b + a) * 0.5] : rings[k][u === Number(k > 0) ? next : i]),
          k ? colors[k - 1] : colors[0],
          () => [0, k ? 1 : -1, 0],
        ),
      );
    }
  }
}

export function locomotive() {
  const f = new Frame();
  panel(
    f,
    [
      [2.17, 2.81, -14.85, 14.32, 1.09],
      [2.79, 3.39, -15, 15.22, 1.27],
      [3.39, 3.71, -15, 15.07, 1.69],
      [3.61, 3.75, -15, 14.96, 1.73],
      [4.5, 3.78, -15, 14.57, 1.733],
      [5.3, 3.786, -15, 13.37, 1.707],
      [5.78, 3.726, -15, 12.965, 1.63],
      [6.06, 3.72, -15, 12.691, 1.52],
      [7.34, 3.688, -15, 11.067, 1.266],
      [8.237, 3.179, -15, 9.545, 1.088],
      [8.91, 2.622, -14.9, 8.387, 0.942],
      [9.149, 2.37, -14.65, 6.81, 0.837],
    ],
    [steel, oxblood, saffron, wine, wine, chalk, ink, glass, glass, chalk, chalk],
  );
  f.hull(
    [
      [6.115, 0, -6.682, 3.82, 8.227],
      [7.839, 0, -6.68, 3.82, 8.227],
      [8.256, 0, -6.86, 3.391, 8.189],
    ],
    wine,
    0.118,
  );
  for (const side of sides) {
    f.block([3.782 * side, 6.776, -7.09], [0.191, 1.729, 13.65], steel);
    f.block([3.821 * side, 3.68, -1.54], [0.139, 0.347, 25.917], chalk);
    f.block([3.81 * side, 4.317, -9.42], [0.173, 0.171, 9.731], saffron);
  }
  f.hull(
    [
      [0.374, 0, 14.589, 2.998, 0.945],
      [1.77, 0, 14.083, 3.22, 1.21],
      [2.61, 0, 14.13, 3.057, 0.871],
    ],
    steel,
  );
  return f.finish();
}

export function dynamo() {
  const f = new Frame();
  panel(
    f,
    [
      [2.42, 3.36, -14.59, 14.59, 0.536],
      [3.14, 3.665, -14.926, 14.926, 0.711],
      [3.291, 3.671, -14.926, 14.926, 0.711],
      [4.62, 3.683, -14.926, 14.926, 0.711],
      [7.068, 3.489, -14.92, 14.92, 0.688],
      [8.288, 2.39, -14.569, 14.569, 0.546],
    ],
    [oxblood, saffron, wine, steel, chalk],
  );
  for (const s of sides) {
    f.block([0, 8.204, s * 7.737], [4.51, 0.637, 9.57], iron);
    f.block([s * 3.52, 5.847, 0], [0.32, 2.664, 3.74], wine);
  }
  return f.finish();
}

export function hopper() {
  const f = new Frame();
  panel(
    f,
    [
      [2.39, 2.048, -9.429, 9.429, 0.384],
      [4.937, 3.574, -13.638, 13.638, 0.671],
      [7.748, 3.718, -14.434, 14.434, 0.876],
      [7.886, 3.942, -14.527, 14.527, 0.873],
      [8.314, 3.931, -14.531, 14.531, 0.873],
      [8.311, 3.326, -13.902, 13.902, 0.782],
      [5.119, 3.215, -13.211, 13.211, 0.655],
      [3.037, 1.82, -9.233, 9.233, 0.326],
    ],
    [iron, oxblood, steel, wine, zinc, steel, steel],
  );
  return f.finish();
}

export function tanker() {
  const f = new Frame();
  f.drum([0, 5.23, 0], 3.188, 23.836, chalk, 3.188, 24, axial);
  for (const s of sides) {
    f.drum([0, 5.23, s * 11.94], 3.229, 1.028, wine, 3.229, 24, axial);
    f.drum([0, 5.23, s * 13.388], 3.133, 2.024, zinc, 1.91, 24, [(s * Math.PI) / 2, 0, 0]);
    f.drum([0, 5.23, s * 14.424], 1.563, 0.723, steel, 1.563, 16, axial);
    f.drum([0, 5.23, s * 6.31], 3.274, 0.716, iron, 3.274, 24, axial);
  }
  return f.finish();
}

export function chassis() {
  const f = new Frame();
  f.block([0, 2.18, 0], [6.42, 0.74, 29.31], ink);
  f.block([0, 1.734, 0], [5.431, 0.35, 27.57], iron);
  f.block([0, 1.042, 0], [4.982, 1.457, 10.51], steel);
  f.block([0, 0.166, 0], [1.451, 0.506, 7.094], iron);
  for (const s of sides) {
    f.block([2.515 * s, 1.003, 0], [0.43, 1.238, 9.369], iron);
    f.block([s * 3.197, 2.24, 0], [0.32, 0.49, 26.424], iron);
  }
  return f.finish();
}
