import { cylinder, lathe } from "@crystal/geometry";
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
  type Parts,
  steel,
  tau,
  tide,
  vermilion,
} from "./parts.ts";

const forward: Vec3 = [Math.PI / 2, 0, 0];

export function opticalBench(hub: Parts) {
  hub.drum([0, 34.8, 0], 19, 0.87, carbon, "alloy", 18.54, 64);
  hub.drum([0, 35.35, 0], 16.8, 0.72, steel, "alloy", 16.2, 64);
  hub.ring([0, 35.84, 0], 15.46, 0.25, copper);
  hub.ring([0, 35.95, 0], 12, 0.16, cyan, "lamp");
  for (const side of [-1, 1]) {
    hub.block([side * 11, 37, 0], [6.6, 4.26, 13.7], ivory, "enamel", origin, 0.77);
    hub.block([side * 11, 36.6, 0], [6.87, 0.72, 13.98], vermilion);
    for (let i = 0; i < 8; i++)
      hub.block([side * 11, 39.21, i * 1.36 - 4.64], [4, 0.68, 0.67], steel, "alloy", [0.33, 0, 0]);
    hub.drum([side * 16, 36, -17], 2.16, 4.12, tide, "enamel", 1.95, 16);
    hub.drum([side * 16, 41.3, -17], 0.48, 7.46, copper, "alloy", 0.36, 12);
    hub.drum([side * 16, 45.65, -17], 0.64, 1.61, cyan, "lamp", 0.62, 12);
    for (let i = 0; i < 5; i++) {
      const x = side * (18 + i * 1.61);
      hub.line(
        [
          [x, 34, -7],
          [x, 35.18, -7],
          [x, 35.18, 9],
          [x, 34, 9],
        ],
        0.27,
        steel,
      );
    }
  }
  hub.drum([0, 37.8, 0], 5, 5.1, ivory, "enamel", 3.2);
  hub.drum([0, 41.38, 0], 3, 3.65, steel, "alloy", 2.94, 24);
  hub.add(
    "enamel",
    lathe(
      [
        [0, -1.8],
        [3.2, -1.68],
        [6, -0.88],
        [8.6, 0.54],
        [8.5, 1.2],
        [6, 0.02],
        [3, -0.82],
        [0, -0.97],
      ],
      48,
    ),
    chalk,
    [0, 43, 0],
    [0.28, 0, -0.39],
  );
  hub.line(
    [
      [0, 42, 0],
      [2.4, 48, 1.64],
    ],
    0.43,
    copper,
  );
  hub.drum([2.4, 48.36, 1.64], 0.69, 1.54, ochre, "enamel");
  for (let i = 0; i < 16; i++) {
    const a = (tau * i) / 16;
    const at = (r: number, y: number): Vec3 => [r * Math.sin(a), y, r * Math.cos(a)];
    hub.block(at(27.55, 7.64), [6.54, 3.83, 1.81], ivory, "enamel", [0, a, 0], 0.5);
    for (const y of [6.88, 7.48, 8.08])
      hub.block(at(28.54, y), [5.22, 0.25, 0.29], steel, "alloy", [0, a, 0]);
    hub.block(at(32.58, 23.97), [7.43, 0.45, 1.52], vermilion, "enamel", [0, a, 0]);
  }
  hub.ring([0, 8.94, 0], 30.1, 0.45, copper);
  hub.ring([0, 7.27, 0], 30.1, 0.38, steel);
  hub.block([0, 13, 28.31], [16.4, 7.38, 1.44], carbon, "sign");
  for (const x of [-7.5, 7.5]) hub.block([x, 13, 25.43], [0.84, 7, 5.2], steel, "alloy");
}

export function instrumentBack(wheel: Parts) {
  wheel.add("alloy", cylinder(6.15, 6.15, 1.76, 36), carbon, [0, 0, -4.45], forward);
  wheel.ring([0, 0, -5.44], 5.42, 0.42, ivory, "enamel", forward);
  wheel.ring([0, 0, -5.57], 3.15, 0.49, copper, "alloy", forward);
  wheel.add("visor", cylinder(2.72, 2.72, 1, 36), glass, [0, 0, -5.85], forward);
  wheel.ring([0, 0, -6.1], 2.66, 0.18, cyan, "lamp", forward);
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12;
    const tip = (radius: number, z: number): Vec3 => [
      radius * Math.cos(a),
      radius * Math.sin(a),
      z,
    ];
    wheel.block(tip(38, -3.45), [8.82, 3.45, 2.13], steel, "alloy", [0, 0, a], 0.43);
    wheel.block(tip(38, -4.48), [5.51, 1.72, 0.47], vermilion, "enamel", [0, 0, a]);
    wheel.line([tip(34, -3.85), tip(6, -2.41)], 0.18, copper);
    wheel.block(tip(39.51, 4), [3.31, 1.03, 0.58], cyan, "lamp", [0, 0, a]);
  }
}

export function sortingHouse(p: Parts) {
  for (const side of [-1, 1]) {
    const x = -6 + side * 9.78;
    for (let i = 0; i < 6; i++) {
      const z = -35 + i * 10;
      p.block([x, 12.6, z], [0.91, 10.64, 9.1], steel, "alloy");
      p.block([x + side * 0.54, 12.63, z], [0.45, 9.34, 7.77], carbon, "alloy");
      for (let j = 0; j < 7; j++)
        p.block(
          [x + side * 0.92, 9.7 + j, z],
          [0.84, 0.63, 7.34],
          i === 2 ? ochre : ivory,
          "enamel",
          [0, 0, -side * 0.33],
        );
      p.block([x + side * 0.88, 19.4, z], [1.34, 0.76, 7.65], vermilion);
      p.block([x + side * 0.77, 18.53, z], [1.34, 0.45, 5.86], cyan, "lamp");
    }
    p.line(
      [
        [x + side * 2.41, 6, 24],
        [x + side * 2.41, 18.36, 24],
        [x + side * 2.41, 18.36, -39],
        [x + side * 2.41, 6, -39],
      ],
      0.36,
      copper,
    );
  }
  for (let i = 0; i < 10; i++)
    p.block([-6, 6.55 + i * 0.31, 27.69], [14, 0.21, 0.85], steel, "alloy");
  for (let x = -13; x <= 1; x += 7) {
    p.block([x, 18.17, 27.86], [6.1, 0.31, 1.66], ochre);
    p.block([x, 18.2, 28.8], [3.1, 0.33, 0.24], cyan, "lamp");
  }
  for (let i = 0; i < 8; i++) {
    const z = -39 + i * 11;
    p.block([94, 6.21, z], [10, 1.87, 8.61], i % 3 === 0 ? tide : ivory, "enamel", origin, 0.66);
    p.block([94, 7.38, z], [9.61, 0.67, 8.48], carbon, "alloy");
    for (let x = 91; x <= 97; x += 2) p.block([x, 7.83, z], [0.58, 0.41, 7.8], ochre);
  }
  for (let i = 0; i < 5; i++) {
    const x = -94 + i * 10;
    p.block([x, 7.84, 23], [8.44, 6.13, 15.4], i % 2 === 0 ? steel : tide, "enamel", origin, 0.37);
    for (let z = 16; z <= 30; z += 2) p.block([x, 8.27, z], [8.88, 5.36, 0.32], ivory);
    p.block([x, 10.84, 23], [7.64, 0.83, 13.56], ochre);
  }
}
