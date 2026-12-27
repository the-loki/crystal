import { cylinder, surface } from "@crystal/geometry";
import type { Vec3 } from "@crystal/renderer";
import { derrick } from "./derrick.ts";
import { bridge } from "./dock.ts";
import { sortingHouse } from "./machinery.ts";
import {
  type Animate,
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
  pose,
  steel,
  tau,
  tide,
  vermilion,
} from "./parts.ts";

export const quay: Vec3 = [246, 0, -145];
const upright: Vec3 = [Math.PI / 2, 0, 0];
export const arms = [-44, 38];
const hubHeight = 14.6;

function pump() {
  const wheel = new Parts();
  for (const side of [-1, 1]) {
    wheel.ring([0, 0, side * 4.8], 14.8, 0.64, vermilion, "enamel", upright);
    wheel.ring([0, 0, side * 4.75], 12.8, 0.44, ivory, "enamel", upright);
    wheel.ring([0, 0, side * 6], 2.62, 0.35, copper, "alloy", upright);
  }
  wheel.add("alloy", cylinder(2.91, 2.91, 11.88, 36), steel, origin, upright);
  for (let i = 0; i < 18; i++) {
    const angle = (i * tau) / 18;
    const here = (r: number, z: number): Vec3 => [Math.cos(angle) * r, Math.sin(angle) * r, z];
    for (const side of [-1, 1]) {
      wheel.line([here(2, side * 4.8), here(15.5, side * 4.8)], 0.25, steel);
      wheel.block(here(14.8, side * 5.11), [1.6, 1, 0.6], ivory, "enamel", [0, 0, angle]);
    }
    wheel.block(here(15.4, 0), [2.81, 0.32, 9.6], ochre, "enamel", [0, 0, angle + 0.35]);
    wheel.block(here(14.2, 0), [0.47, 1.32, 9.34], steel, "alloy", [0, 0, angle + 0.35]);
  }
  return wheel;
}

function intake(p: Parts, x: number) {
  p.block([x, 3.9, 52], [12, 2.3, 15], tide, "enamel", origin, 0.6);
  p.line(
    [
      [x, hubHeight, 55],
      [x, hubHeight, 79],
    ],
    1.62,
    copper,
    "alloy",
    18,
  );
  for (const z of [58, 74]) {
    for (const side of [-1, 1]) {
      p.line(
        [
          [x + side * 9, 3, z],
          [x, hubHeight, z],
        ],
        0.68,
        ivory,
        "enamel",
        8,
      );
      p.line(
        [
          [x + side * 9, 3, z],
          [x + side * 9, 3, z - 18],
        ],
        0.98,
        steel,
      );
      p.drum([x + side * 9, 1, z], 3.9, 4.6, vermilion, "enamel", 3.4, 20);
      p.ring([x + side * 9, 2, z], 3.68, 0.24, ivory, "enamel");
    }
    p.add("alloy", cylinder(2.29, 2.29, 3, 24), carbon, [x, hubHeight, z], upright);
  }
  p.block([x, hubHeight, 50], [8, 6.4, 15.8], ivory, "enamel", origin, 1.1);
  p.block([x, hubHeight + 2.2, 50], [8.3, 0.94, 15.98], vermilion);
  p.line(
    [
      [x, 4.6, 48],
      [x, 10.9, 48],
    ],
    2.26,
    carbon,
    "alloy",
    14,
  );
  for (let i = 0; i < 7; i++)
    p.block([x, hubHeight + 3.4, 46 + i * 1.25], [5, 0.51, 0.63], steel, "alloy");
}

function cylinderBank(p: Parts, x: number, z: number, height: number) {
  p.drum([x, 8 + height * 0.5, z], 9.5, height, ivory, "enamel", 9.5, 34);
  p.drum([x, 8, z], 7, 7, carbon, "alloy", 10);
  p.drum([x, height + 6, z], 9.62, 3.52, tide, "enamel");
  p.drum([x, height + 9, z], 9.65, 2.3, chalk, "enamel", 5);
  p.drum([x, height + 10, z], 5, 1.12, steel, "alloy");
  p.ring([x, height + 10.65, z], 4.3, 0.24, ochre, "enamel");
  for (let y = 10; y < height + 3; y += 5) p.ring([x, y, z], 9.46, 0.19, steel);
  for (let i = 0; i < 10; i++) {
    const a = (i * tau) / 10,
      xx = x + 9.63 * Math.cos(a),
      zz = z + 9.63 * Math.sin(a);
    p.line(
      [
        [xx, 4.8, zz],
        [xx, height + 8.2, zz],
      ],
      0.19,
      copper,
    );
  }
  p.line(
    [
      [x, height + 10, z],
      [x, height + 13, z],
      [x + 11.39, height + 13, z],
      [x + 11.39, 4.8, z],
    ],
    0.66,
    steel,
    "alloy",
    10,
  );
}

function pile(phase: number) {
  return surface(36, 19, (u, v) => {
    const a = u * tau;
    const ridge =
      Math.sin(a * 9 + 3 * v + phase) +
      0.42 * Math.cos(a * 17 - v * 5) +
      0.25 * Math.sin(a * 25 + phase);
    const band = 0.46 * Math.sin(v * 32 - a * 3 + phase) + 0.17 * Math.cos(v * 97 + a * 5);
    const r = (1 - v) ** 0.73 * (1 + 0.093 * ridge + 0.026 * band);
    return [
      Math.cos(a) * r + 0.18 * v,
      -0.1 + v + 0.03 * r * band,
      -Math.sin(a) * r + 0.16 * v * v,
    ];
  });
}

function heap(p: Parts) {
  for (let i = 0; i < 7; i++) {
    const x = 15 + (i % 3) * 26,
      z = i < 3 ? -24 : 9;
    const scale = 16 + 6 * Math.sin(i * 3.72);
    p.add(
      "salt",
      pile(i),
      chalk,
      [x + i * 1.5, 5, z],
      [0, 1.07 * i, 0],
      [scale * 1.22, scale * 0.88, scale],
    );
  }
}

function apron(p: Parts) {
  p.block([0, 1.4, 0], [204, 6.3, 98], carbon, "alloy", origin, 2);
  p.block([0, 3.4, 0], [205, 3.2, 100], ivory, "enamel", origin, 1.15);
  p.block([0, 2.2, 0], [206, 1.54, 101], tide);
  p.block([0, 5, 0], [201, 0.42, 97], steel, "grate");
  for (const side of [-1, 1]) {
    for (let i = -90; i <= 90; i += 12) {
      p.block([i, 2.2, side * 50], [4.8, 6.7, 3.8], carbon, "alloy", origin, 0.55);
      p.block([i, 4.2, side * 51.75], [4.34, 0.72, 0.69], ochre);
    }
    p.block([side * 101, 5.3, 0], [0.82, 0.87, 94], vermilion);
    p.block([0, 5.7, side * 47], [200, 0.75, 1.6], copper, "alloy");
  }
  for (const x of arms) intake(p, x);
  for (let i = 0; i < 6; i++)
    cylinderBank(p, -83 + (i % 3) * 26, i < 3 ? -31 : -6, i < 3 ? 32 : 21);
  heap(p);
  p.block([-6, 14.3, -7], [19, 19, 69], tide, "enamel", origin, 2.1);
  p.block([-6, 23, -7], [20, 8, 70.2], glass, "visor", origin, 1.6);
  p.block([-6, 27, -7], [23, 1.2, 72], ivory, "enamel", origin, 0.52);
  p.block([-6, 13.14, 27.63], [14.6, 6.57, 0.49], carbon, "sign");
  p.block([-6, 20, -7], [21, 0.53, 71], cyan, "lamp");
  for (let i = -39; i < 29; i += 4) p.block([-6, 23, i], [20.55, 7.2, 0.35], ivory);
}

export function works(place: Place): Animate {
  const run = derrick(place, quay);
  const site = new Parts();
  apron(site);
  sortingHouse(site);
  place("works", site, [pose(quay)]);
  bridge(place, "causeway", quay[0], quay[2], 44, 96);
  const wheels = arms.map((x) => pose([quay[0] + x, hubHeight, quay[2] + 66]));
  place("wheel", pump(), wheels, true);
  return (time) => {
    run(time);
    for (const [i, model] of wheels.entries()) {
      const angle = time * 0.31 + i * 2.41;
      model[0] = model[5] = Math.cos(angle);
      model[1] = Math.sin(angle);
      model[4] = -model[1];
    }
  };
}
