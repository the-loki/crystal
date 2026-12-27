import type { Vec3 } from "@crystal/geometry";
import { sign } from "../quarry/sign.ts";
import { Frame, iron, ivory, ramp, steel, tau } from "../solar/frame.ts";
import {
  bronze,
  carbon,
  ergSite,
  ice,
  linen,
  mount,
  saffron,
  sides,
  teal,
  type Yard,
} from "./yard.ts";

function plinth() {
  const d = new Frame();
  d.drum([0, -2.4, 0], 32, 3.64, teal, 34, 32);
  d.drum([0, -4.018, 0], 32, 1.21, bronze, 33, 32);
  d.drum([0, -5.818, 0], 25.17, 2.423, carbon, 30, 32);
  d.drum([0, -7.71, 0], 14.2, 1.461, iron, 24.44, 32);
  for (let i = 0; i < 16; i++) {
    const a = (tau * i) / 16,
      x = Math.sin(a),
      z = Math.cos(a);
    if (!i) continue;
    d.beam(
      [12 * x, -7.93, 12 * z],
      [34.61 * x, -2.326, 34.61 * z],
      2.741,
      2.826,
      i % 4 ? steel : ivory,
    );
    d.block([34.571 * x, -1.183, 34.571 * z], [3.018, 1.86, 3.51], carbon, 0, [0, a, 0]);
    d.block([35.998 * x, -1.113, 35.998 * z], [2.636, 1.124, 0.92], ice, 0, [0, a, 0]);
  }
  return d.finish();
}
function gantry(site: Yard) {
  const d = new Frame();
  d.block([0, -2.885, 112], [22, 4.267, 160], teal);
  d.block([0, -4.561, 114], [14.2, 3.883, 161], carbon);
  for (const z of [79, 141]) {
    const y = site.ground(0, z);
    d.hull(
      [
        [y - 14, 0, z, 18, 17],
        [-8, 0, z, 9, 8],
        [-4.2, 0, z, 16, 18],
      ],
      carbon,
    );
    d.hull(
      [
        [-16, 0, z, 10.8, 10.7],
        [-12, 0, z, 11.8, 11.6],
        [-5, 0, z, 16.8, 17.8],
      ],
      ivory,
    );
    d.block([0, -6.27, z], [34.7, 2.691, 27.8], teal);
    for (const s of sides) {
      d.block([s * 17.2, -6.24, z], [0.496, 0.657, 24.61], ice);
      d.beam([s * 10.47, y - 3, z - 5], [s * 11.54, -6.17, z - 10], 1.73, 2.33, teal);
    }
  }
  for (const side of sides) {
    d.beam([8 * side, -15, 78], [13 * side, -6, 3], 2.6, 4.7, saffron);
    d.beam([6 * side, -12, 87], [11 * side, -5, 12], 1.8, 2.2, iron);
    d.beam([8 * side, -16, 78], [9 * side, -6, 146], 2.6, 5.2, iron);
    d.block([side * 10.73, -1.185, 109], [1.566, 1.41, 153], ivory);
  }
  return d.finish();
}
function lamps() {
  const d = new Frame();
  for (const s of sides) {
    for (let i = 0; i < 26; i++) {
      const z = 34.813 + i * 4.762;
      d.block([s * 10.771, -0.398, z], [1.222, 0.219, 3.121], ice);
      d.block([s * 6.84, -0.718, z], [0.29, 0.113, 3.121], i % 6 ? saffron : linen);
    }
    d.block([s * 11.232, 0.948, 112], [0.258, 0.357, 111.6], bronze);
    for (let i = 0; i < 21; i++)
      d.block([s * 11.23, 0.008, 56.33 + i * 5.54], [0.292, 2.049, 0.289], carbon);
  }
  return d.finish();
}
function causeway() {
  const d = new Frame();
  for (const s of sides) {
    d.block([s * 10.178, -0.236, 111], [1.024, 0.414, 110.7], teal);
    for (let i = 0; i < 6; i++) {
      const z = 61.513 + i * 19.761;
      d.hull(
        [
          [-6, s * 12.6, z, 1.118, 1.996],
          [1, s * 12.6, z, 1.3, 1.653],
          [5.51, s * 13.8, z, 0.94, 1.53],
          [7.614, s * 14.426, z, 0.584, 0.692],
        ],
        teal,
      );
      d.block([s * 13.87, 6.228, z - 1.204], [1.339, 1.214, 0.549], ice, 0, [0, 0, -s * 0.276]);
    }
    d.block([s * 8.411, -0.732, 112], [0.66, 0.093, 157], carbon);
    d.add(sign("06", 4.09, ivory), [s * 9.74, -8.893, 66.139], [0, Math.PI, 0]);
  }
  return d.finish();
}
export function cantilever(site: Yard) {
  site.add(plinth());
  const pad = new Frame();
  pad.drum([0, -0.316, 0], 34, 0.632, ivory, 34, 32);
  const survey = { ...mount(), parameter: 0 };
  site.add(pad.finish(), [survey], { variant: 1952, motion: "survey" });
  site.add(gantry(site));
  site.add(causeway(), undefined, { range: 2610 });
  const path = { ...mount(), parameter: 0 };
  site.add(lamps(), [path], { motion: "approach", variant: 1953, range: 3340 });
  return (craft: Vec3, active: number) => {
    survey.parameter = active;
    const distance = Math.hypot(
      craft[0] - ergSite[0],
      craft[1] - ergSite[1],
      craft[2] - ergSite[2],
    );
    path.parameter = 1 - ramp(distance, 125, 461);
  };
}
