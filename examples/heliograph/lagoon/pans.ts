import { surface } from "@crystal/geometry";
import type { Vec3 } from "@crystal/renderer";
import {
  carbon,
  chalk,
  copper,
  ivory,
  ochre,
  Parts,
  type Place,
  pose,
  steel,
  tide,
} from "./parts.ts";

const palette: Vec3[] = [
  [0.014, 0.264, 0.296],
  [0.043, 0.451, 0.42],
  [0.228, 0.557, 0.47],
  [0.28, 0.47, 0.34],
  [0.74, 0.522, 0.341],
  [0.57, 0.15, 0.145],
  [0.503, 0.072, 0.102],
  [0.863, 0.424, 0.391],
  [0.88, 0.737, 0.655],
];

// Water travels towards the harvest quay. Different residence times expose a
// progression of mineral precipitates and pigment-producing microbes.
export const beds = [
  { z: -689, depth: 146, x: [-194, -10, 165, 360, 505], color: [0, 1, 3, 5] },
  { z: -523, depth: 117, x: [-231, -118, 35, 179, 310, 442, 600], color: [2, 0, 3, 4, 6, 4] },
  {
    z: -387,
    depth: 113,
    x: [-192, -49, 54, 185, 323, 464, 610, 703],
    color: [1, 3, 5, 8, 7, 6, 3],
  },
  { z: -255, depth: 141, x: [394, 503, 637, 737], color: [7, 5, 4] },
  { z: -94, depth: 157, x: [395, 529, 632, 742], color: [8, 5, 1] },
  { z: 84, depth: 116, x: [485, 632, 742], color: [4, 2] },
];

export function shoreline(a: number, b: number, h: number): Vec3 {
  return [
    a + Math.sin(b * 0.006) * 31 + 19 * Math.sin(a * 0.008 + b * 0.009),
    h,
    b + 24 * Math.sin(a * 0.008 - 0.16),
  ];
}

function cell(
  pans: Parts,
  x: number,
  z: number,
  width: number,
  depth: number,
  color: Vec3,
  left: boolean,
) {
  function point(u: number, v: number, h: number): Vec3 {
    return shoreline(x + u * width, z - v * depth, h);
  }
  const h = 0.94 + color[1] * 0.63;
  pans.add(
    "brine",
    surface(7, 7, (u, v) => point(u, v, h)),
    color,
  );
  for (let i = 0; i < 4; i++) {
    if (i === 2 && !left) continue;
    const edge = (t: number, inset: number, y: number) => {
      if (i < 2) return point(t, i + ((i === 0 ? -1 : 1) * inset) / depth, y);
      return point(i - 2 + ((i === 2 ? -1 : 1) * inset) / width, t, y);
    };
    const lane = (t: number, y: number) => edge(t, 0, y);
    const side = i === 0 || i === 3 ? -1 : 1;
    pans.add(
      "enamel",
      surface(7, 1, (u, v) => edge(u, side * (v - 0.5) * 6.9, 2.18)),
      ivory,
    );
    for (const s of [-1, 1]) {
      pans.add(
        "enamel",
        surface(7, 1, (u, v) => {
          const t = s * side === 1 ? v : 1 - v;
          return edge(u, s * (3.45 + t * 1.6), 2.18 - 3.1 * t);
        }),
        s === -1 ? chalk : steel,
      );
    }
    if (i === 0 || i === 3) {
      const pipe = Array.from({ length: 8 }, (_, index) => lane(index / 7, 2.74));
      pans.line(pipe, 0.47, copper);
      // The preceding cell already owns the support at a shared corner.
      for (let j = i === 0 && !left ? 3 : 0; j <= 6; j += 3) {
        const [x, , z] = pipe[j];
        pans.block([x, 2.91, z], [2.4, 1.62, 2.3], steel, "alloy");
        pans.block([x, 3.79, z], [2.5, 0.28, 2.44], ochre);
      }
    }
  }
  const [px, , pz] = point(0.12, 0.03, 0);
  pans.block([px, 3, pz], [9, 3.4, 5.6], tide);
  pans.block([px, 4.86, pz], [9.9, 0.41, 6], chalk);
  pans.drum([px, 4.9, pz], 1.4, 1.1, carbon, "alloy", 1.24, 12);
}

export function pans(place: Place) {
  const salt = new Parts();
  for (const row of beds) {
    row.color.forEach((index, i) => {
      cell(
        salt,
        row.x[i],
        row.z + row.depth,
        row.x[i + 1] - row.x[i],
        row.depth,
        palette[index],
        i === 0,
      );
    });
  }
  place("pans", salt, [pose()]);
}
