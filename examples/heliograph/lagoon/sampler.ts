import { type MeshData, surface, transform } from "@crystal/geometry";
import { fittings } from "./fittings.ts";
import {
  carbon,
  chalk,
  copper,
  cyan,
  glass,
  ivory,
  ochre,
  origin,
  Parts,
  type Place,
  steel,
  tau,
  tide,
  vermilion,
} from "./parts.ts";
import { boatAt } from "./patrol.ts";

function outriggers(kit: Parts) {
  const rings = [
    [-4.08, 0.095, 0, 0],
    [-4.06, 0.095, 0.44, 0.59],
    [-3.96, 0.11, 0.49, 0.635],
    [-3.74, 0.12, 0.49, 0.636],
    [2.62, 0.12, 0.49, 0.636],
    [2.9, 0.13, 0.48, 0.62],
    [2.91, 0.13, 0.48, 0.62],
    [3.42, 0.17, 0.456, 0.59],
    [3.94, 0.2, 0.37, 0.571],
    [4.27, 0.24, 0.281, 0.53],
    [4.48, 0.292, 0.17, 0.475],
    [4.62, 0.36, 0.091, 0.396],
    [4.72, 0.43, 0.05, 0.295],
    [4.77, 0.53, 0.025, 0.177],
    [4.78, 0.58, 0, 0],
  ];
  const float = surface(
    22,
    rings.length - 1,
    (u, v) => {
      const [z, center, width, height] = rings[Math.round(v * (rings.length - 1))];
      return [width * Math.cos(tau * u), center + height * Math.sin(tau * u), z];
    },
    (_u, _v, [, y, z]) => (y < 0.02 ? carbon : z > 2.905 ? vermilion : tide),
  );
  for (const s of [-1, 1]) {
    const x = s * 1.2;
    kit.add("enamel", float, [1, 1, 1], [x, 0, 0]);
    kit.block([x, 0.06, -4.04], [0.96, 0.82, 0.14], carbon);
    kit.block([x, 0.025, -4.18], [0.55, 0.48, 0.36], steel, "alloy");
    kit.block([x, 0.32, -4.24], [0.4, 0.12, 0.12], ivory);
    kit.line(
      [
        [s * 1.63, 0.38, -3.95],
        [s * 1.65, 0.38, 2.68],
        [s * 1.57, 0.38, 3.91],
        [s * 1.26, 0.52, 4.7],
      ],
      0.039,
      carbon,
    );
    kit.line(
      [
        [s * 1.64, 0.43, -3.95],
        [s * 1.64, 0.43, 2.67],
        [s * 1.568, 0.43, 3.94],
        [s * 1.26, 0.57, 4.69],
      ],
      0.018,
      chalk,
    );
    kit.ring([x, 0.05, -4.39], 0.184, 0.042, steel, "alloy", [Math.PI / 2, 0, 0]);
    kit.block([x, 0.05, -4.378], [0.31, 0.318, 0.035], carbon);
    for (const z of [-3, -1.3, 0.8, 2.39]) {
      kit.block([1.48 * s, 0.79, z], [0.11, 0.059, 0.31], carbon);
      kit.block([1.46 * s, 0.845, z], [0.082, 0.05, 0.19], steel);
    }
    kit.block([x, 0.61, 0.09], [0.63, 0.32, 7.69], ivory);
    kit.line(
      [
        [x, 0.66, 3.86],
        [x, 0.96, 3.67],
        [x, 1.03, 2.84],
        [x, 0.71, 2.54],
      ],
      0.033,
      steel,
    );
    for (const z of [-3.2, -0.28, 2.27]) kit.block([x * 1.21, 0.48, z], [0.29, 0.38, 0.13], ochre);
    kit.block([x, 0.82, -0.64], [0.17, 0.16, 3.48], carbon);
    kit.line(
      [
        [x, 0.85, -2.24],
        [x, 1.08, -2.2],
        [x, 1.08, 0.96],
        [x, 0.85, 1.28],
      ],
      0.042,
      ivory,
    );
  }
}

function solarPanels(kit: Parts) {
  kit.block([0, 1.12, -0.86], [2.27, 0.77, 3.63], vermilion, "enamel", origin, 0.14);
  kit.block([0, 1.17, 0.96], [1.92, 0.43, 0.43], carbon, "enamel", [-0.31, 0, 0]);
  kit.block([0, 1.26, 1.167], [1.42, 0.17, 0.1], glass, "visor", [-0.31, 0, 0]);
  kit.block([0, 1.56, -1.14], [2.3, 0.14, 2.89], steel, "alloy");
  for (const side of [-1, 1]) {
    const x = side * 0.55;
    kit.block([x, 1.644, -1.14], [1.041, 0.051, 2.72], [0.025, 0.074, 0.112], "visor");
    for (let k = -4; k <= 4; k++)
      kit.block([x, 1.677, -1.14 + k * 0.27], [1.035, 0.018, 0.012], steel);
    kit.block([x, 1.678, -1.14], [0.014, 0.024, 2.723], chalk);
    for (let i = 0; i < 9; i++)
      kit.block([1.13 * side, 1.14, -1.1 + i * 0.077], [0.075, 0.21, 0.034], carbon);
  }
}

function instruments(kit: Parts) {
  kit.drum([0, 1.21, 2], 0.49, 0.89, ivory, "enamel", 0.29, 12);
  kit.drum([0, 2.08, 2], 0.088, 1.54, steel, "alloy", 0.069, 12);
  kit.drum([0, 2.5, 2], 0.24, 0.16, vermilion, "enamel", 0.27, 16);
  kit.drum([0, 2.74, 2], 0.257, 0.33, chalk, "enamel", 0.195, 16);
  kit.drum([0, 2.99, 2], 0.086, 0.18, cyan, "lamp", 0.086, 12);
  kit.block([0, 2.23, 2], [1.54, 0.097, 0.17], ivory);
  for (const s of [-1, 1]) {
    kit.drum([s * 0.68, 2.34, 2], 0.09, 0.23, s < 0 ? vermilion : cyan, "lamp", 0.09, 12);
    kit.line(
      [
        [s * 0.6, 0.78, 1.87],
        [s * 0.58, 1.1, 1.87],
        [s * 0.35, 1.79, 2],
        [0, 2.19, 2],
      ],
      0.04,
      copper,
    );
    kit.block([s * 0.57, 0.88, -3.42], [0.45, 0.27, 0.74], ochre);
    kit.line(
      [
        [s * 0.68, 0.76, -3.45],
        [s * 0.68, 1.44, -3.45],
        [s * 0.68, 1.98, -4.32],
        [0, 1.98, -4.32],
      ],
      0.064,
      ivory,
    );
  }
  kit.line(
    [
      [0, 1.98, -4.32],
      [0, 1.08, -4.53],
    ],
    0.026,
    steel,
  );
  kit.drum([0, 0.89, -4.53], 0.139, 0.52, steel, "alloy", 0.139, 12);
  kit.drum([0, 0.89, -4.53], 0.144, 0.27, ochre, "enamel", 0.144, 12);
}

function deck(kit: Parts) {
  kit.drum([0, 0.92, 2], 0.55, 0.08, carbon, "enamel", 0.55, 18);
  kit.drum([0, 1.59, 2], 0.31, 0.08, carbon, "enamel", 0.31, 18);
  kit.drum([0, 2.07, 2], 0.118, 0.19, ivory, "enamel", 0.118, 12);
  kit.drum([0, 2.61, 2], 0.26, 0.075, glass, "visor", 0.26, 16);
  kit.ring([0, 1.87, -4.23], 0.147, 0.041, carbon, "enamel", [0, 0, Math.PI / 2]);
  kit.block([0, 1.1, -2.698], [1.64, 0.42, 0.057], tide, "enamel", origin, 0.026);
  for (let k = 0; k < 7; k++)
    kit.block([-0.422 + k * 0.067, 1.1, -2.74], [0.036, 0.25, 0.061], carbon);
  for (const sign of [-1, 1]) {
    kit.line(
      [
        [sign * 0.78, 1.41, -2.73],
        [sign * 0.78, 1.6, -2.73],
        [sign * 0.78, 1.68, -2.732],
      ],
      0.027,
      steel,
    );
    kit.block([sign * 0.9, 1.394, -2.69], [0.16, 0.06, 0.049], sign === 1 ? ochre : cyan, "lamp");
    kit.block([sign * 0.57, 1.018, -3.43], [0.43, 0.083, 0.53], carbon);
    kit.block([sign * 0.7, 0.902, 3.09], [0.28, 0.084, 0.82], carbon);
    kit.line(
      [
        [sign * 0.7, 0.91, 3.1],
        [sign * 0.7, 1.13, 3.1],
        [sign * 0.7, 1.13, 3.32],
        [sign * 0.7, 0.89, 3.32],
      ],
      0.035,
      ivory,
    );
    for (let k = 0; k < 3; k++)
      kit.block([sign * 0.7, 0.96, 2.73 + k * 0.062], [0.228, 0.035, 0.036], ochre);
  }
  kit.drum([0, 0.98, 3.27], 0.24, 0.18, ivory, "enamel", 0.22, 16);
  kit.drum([0, 1.09, 3.27], 0.18, 0.09, glass, "visor", 0.18, 16);
  kit.drum([0, 1.155, 3.27], 0.2, 0.059, ivory, "enamel", 0.144, 16);
  for (let i = 0; i < 6; i++) kit.block([0, 0.896, 2.61 + i * 0.051], [0.83, 0.027, 0.023], carbon);
}

// Bake metre-scale coordinates before the animated pose. Below the gunwale
// preserve a level waterline. Above it tilt the projection across the deck.
export function localPaint({ vertices: v }: MeshData) {
  for (let i = 0; i < v.length; i += 12) {
    const deck = Math.max(0, Math.min(1, (v[i + 1] - 0.5) * 3));
    v[i + 6] = v[i + 2] + 0.61 * v[i];
    v[i + 7] = v[i + 1] + v[i] * (0.41 * deck - 0.026);
  }
}

export function sampler(place: Place) {
  const kit = new Parts();
  outriggers(kit);
  kit.block([0, 0.66, 0], [2.84, 0.33, 7.74], ivory, "enamel", origin, 0.12);
  kit.block([0, 0.81, 2.56], [1.93, 0.15, 2.34], steel);
  deck(kit);
  solarPanels(kit);
  instruments(kit);
  fittings(kit);
  const model = transform();
  place("sampler", kit, [model], true);
  return (time: number) => {
    const { position, rotation } = boatAt(time);
    model.set(transform(position, rotation));
  };
}
