import type { Vec3 } from "@crystal/renderer";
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
  path,
  pose,
  steel,
  tide,
  vermilion,
} from "./parts.ts";

function crane(plant: Parts) {
  for (const side of [-1, 1]) {
    const z = side * 6;
    const tip: Vec3 = [0, 74, z * 0.26];
    plant.line([[-13, 26, z], [0, 61, z * 0.5], tip], 1.19, vermilion, "enamel", 10);
    plant.line(
      [
        [6, 26, z],
        [0, 61, z * 0.5],
      ],
      1.19,
      ivory,
      "enamel",
      10,
    );
    for (const x of [-47, -30, 45, 73, 92]) plant.line([tip, [x, 55, z * 0.64]], 0.21, carbon);
    for (let y = 30; y <= 46; y += 5) {
      const span = (60 - y) * 0.35;
      plant.line(
        [
          [-1.26 - span, y, z * 0.8],
          [span - 2, y + 4, z * 0.8],
        ],
        0.56,
        steel,
      );
      plant.line(
        [
          [-1.26 - span, y + 4, z * 0.8],
          [span - 2, y, z * 0.8],
        ],
        0.56,
        steel,
      );
    }
  }
  plant.drum([0, 74, 0], 2.25, 4, ivory, "enamel", 2.1, 16);
  plant.drum([0, 77, 0], 1.43, 2, vermilion, "lamp", 1.27, 16);
  plant.block([23, 48, 0], [143, 1.8, 8.7], carbon, "alloy", origin, 0.5);
  for (const z of [-3.9, 3.9]) {
    for (const y of [49.1, 55.1])
      plant.block([23, y, z], [143, 0.87, 1.05], y > 50 ? vermilion : ivory);
    for (let i = -48; i < 92; i += 7)
      plant.line(
        [
          [i, 49, z],
          [i + 3.5, 55, z],
          [i + 7, 49, z],
        ],
        0.45,
        ochre,
        "enamel",
      );
    plant.block([29, 47.06, z], [128, 0.42, 0.51], copper, "alloy");
  }
  plant.block([93, 52, 0], [2.25, 8.1, 9.3], vermilion);
  plant.block([94.25, 52, 0], [0.82, 2.85, 7.86], chalk);
  plant.drum([92.6, 56.6, 0], 0.73, 2.55, vermilion, "lamp");
  plant.block([-39, 44.1, 0], [17, 9.38, 11], steel, "alloy", origin, 0.84);
  plant.block([-39, 47.2, 0], [17.7, 2.28, 11.6], vermilion);
  for (let i = -45; i <= -34; i += 2)
    plant.block([i, 42.2, 0], [0.96, 5.72, 11.33], carbon, "alloy");
  plant.block([7.12, 42, -0.18], [9.18, 11.36, 13.6], ivory, "enamel", origin, 1);
  plant.block([7.86, 42.5, 0], [8.91, 5.1, 14.26], glass, "visor", origin, 0.84);
  plant.block([7.86, 40.15, 0], [9.47, 0.55, 14.64], cyan, "lamp");
  for (let i = 0; i < 6; i++) plant.block([7.8, 46.81, -5.52 + i * 2.2], [8.87, 1.71, 0.42], tide);
}

function haul() {
  const p = new Parts();
  p.block([0, 0, 0], [9, 3.5, 9.82], ochre, "enamel", origin, 0.69);
  for (const s of [-1, 1]) {
    for (const z of [-3, 3])
      p.line(
        [
          [s * 3, 0, z],
          [s * 2.6, -15, z],
        ],
        0.16,
        carbon,
      );
    p.block([s * 2.3, -16, 0], [5, 5.8, 10.2], vermilion, "enamel", [0, 0, -0.63 * s], 0.54);
    p.block([s * 3.2, -15.56, 0], [1.31, 3.2, 10.64], ivory, "enamel", [0, 0, -0.64 * s], 0.47);
    for (let i = -4; i <= 4; i += 2)
      p.block([s * 2.41, -18.64, i], [2.4, 1.39, 0.67], steel, "alloy");
  }
  return p;
}

function conveyor(plant: Parts) {
  const start = -216,
    end = -32;
  const gradient = 0.143,
    length = (end - start) * Math.hypot(1, gradient);
  const belt = (z: number) => 6 + (z - start) * gradient;
  const pitch = -Math.atan(gradient);
  const z = 0.5 * (start + end);
  plant.block([0, belt(z), z], [9, 1.92, length], carbon, "belt", [pitch, 0, 0]);
  for (const side of [-1, 1]) {
    const x = side * 4.84;
    for (const y of [-2, 1.4])
      plant.block([x, belt(z) + y, z], [0.81, 0.83, length], y > 0 ? ochre : steel, "enamel", [
        pitch,
        0,
        0,
      ]);
    for (let i = start; i < end; i += 8)
      plant.line(
        [
          [x, belt(i) - 2, i],
          [x, belt(i + 4) + 1, i + 4],
          [x, belt(i + 8) - 2, i + 8],
        ],
        0.31,
        ivory,
        "enamel",
      );
    for (let i = start; i < end; i += 32) {
      plant.line(
        [
          [x, 1, i],
          [x, belt(i) - 1.24, i],
        ],
        0.86,
        steel,
      );
      plant.drum([x, 1.46, i], 2.4, 3.6, ivory, "enamel", 1.87, 12);
    }
  }
  plant.block([0, 5, -212], [24, 4.2, 11.8], ochre, "enamel", origin, 0.95);
  for (let x = -11; x < 12; x += 1.7)
    plant.block([x, 2.5, -217], [0.84, 3.7, 3.6], steel, "alloy", [-0.63, 0, 0]);
  for (const side of [-1, 1]) {
    plant.block([side * 9, 7.31, -213], [4.5, 3.6, 6.4], ivory, "enamel", origin, 0.65);
    plant.block([side * 9, 7.85, -213], [4.78, 1.2, 6.9], tide);
  }
}

export function derrick(place: Place, quay: Vec3) {
  const plant = new Parts();
  crane(plant);
  conveyor(plant);
  plant.block([-11, 37, -7], [6, 9.1, 16], chalk, "enamel", origin, 0.78);
  for (const s of [-1, 1])
    plant.line(
      path(12, (t) => [-13 - 24 * t, 37 + 6 * t - 11 * t * (1 - t), s * 5]),
      0.22,
      copper,
    );
  place("derrick", plant, [pose(quay)]);
  const winch = pose([quay[0] + 44, 46, quay[2]]);
  const center = winch[12];
  place("haul", haul(), [winch], true);
  return (time: number) => {
    winch[12] = center + 27 * Math.sin(time * 0.19);
  };
}
