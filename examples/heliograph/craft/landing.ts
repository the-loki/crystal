import { cylinder, surface, transform, type Vec3 } from "@crystal/geometry";
import { joint } from "./joint.ts";
import {
  black,
  carbon,
  half,
  ivory,
  type Kit,
  mix,
  path,
  silver,
  tau,
  titanium,
  vermilion,
} from "./kit.ts";

const mountX = 0.932,
  mountY = -0.314,
  reach = 1.393,
  offset = 0.306;
const down = 1.467;
const sole = 0.151;
export const gearClearance = -mountY + reach * Math.sin(down) + sole;

export function lower(
  base: Float32Array,
  arms: Float32Array[],
  foot: Float32Array,
  index: number,
  gear: number,
) {
  const angle = mix(0.136, down, gear);
  joint(arms[index * 2], base, 0, -angle, mountX, mountY, -1.282);
  joint(arms[index * 2 + 1], base, 0, -angle, mountX, mountY, 1.282);
  joint(
    foot,
    base,
    0,
    0,
    mountX + offset,
    mountY - reach * Math.sin(angle),
    -reach * Math.cos(angle),
  );
}

export function arm(kit: Kit) {
  for (const [x, z] of [
    [0, 0],
    [offset, -reach],
  ]) {
    const across = transform([x, 0, z], [0, 0, half]);
    kit.add("graphite", cylinder(0.094, 0.094, 0.212, 18), carbon, across);
    kit.add("alloy", cylinder(0.061, 0.061, 0.246, 16), silver, across);
    kit.add("graphite", cylinder(0.036, 0.036, 0.256, 8), black, across);
  }
  const shaft = (t: number): Vec3 => [offset * t, 0, -reach * t];
  kit.line("alloy", path(3, shaft), 0.053, silver, 12);
  kit.line("graphite", [shaft(0.046), shaft(0.691)], 0.074, carbon, 12);
  for (const t of [0.113, 0.606, 0.876]) {
    kit.line("alloy", [shaft(t), shaft(t + 0.047)], 0.079, titanium, 12);
  }
  kit.line("ceramic", [shaft(0.19), shaft(0.249)], 0.078, vermilion, 12);
  kit.line(
    "alloy",
    path(12, (t) => {
      const [x, y, z] = shaft(t);
      return [x - 0.078 - 0.087 * Math.sin(Math.PI * t), y, z];
    }),
    0.022,
    titanium,
    7,
  );
}

// The front shoe curves up to clear small changes of grade on the flats.
export function skid(kit: Kit) {
  const stations = [
    [2.057, 0.19, 0.043, 0.011],
    [1.897, 0.073, 0.083, 0.034],
    [1.594, -0.052, 0.109, 0.061],
    [1.37, -0.078, 0.116, 0.073],
    [-1.396, -0.078, 0.116, 0.073],
    [-1.714, -0.057, 0.108, 0.066],
    [-1.906, 0.01, 0.09, 0.046],
    [-1.993, 0.039, 0.056, 0.013],
  ];
  const runner = surface(
    20,
    stations.length - 1,
    (u, t) => {
      const [z, y, width, h] = stations[Math.round(t * (stations.length - 1))];
      const angle = tau * u;
      return [width * Math.sin(angle), y + h * Math.cos(angle), z];
    },
    (u, v) => (Math.abs(u - 0.5) < 0.25 ? black : v < 0.21 ? vermilion : ivory),
  );
  kit.add("graphite", runner, [1, 1, 1]);
  for (const z of [-1.282, 1.282]) {
    kit.line(
      "alloy",
      [
        [0, -0.026, z - 0.26],
        [0, 0.028, z],
        [0, -0.026, z + 0.26],
      ],
      0.056,
      titanium,
      8,
    );
  }
  kit.line(
    "ceramic",
    [
      [0.113, -0.067, -1.382],
      [0.113, -0.067, 1.389],
    ],
    0.014,
    vermilion,
    6,
  );
}
