import { plane, transform, type Vec3 } from "@crystal/geometry";
import { courts } from "./ground.ts";
import type { Site, Update } from "./kit.ts";
import {
  alloy,
  amber,
  basanite,
  copper,
  dark,
  Mason,
  oldGold,
  patina,
  radial,
  tau,
  zero,
} from "./masonry.ts";
import { gates, span } from "./thresholds.ts";

function lamp() {
  const f = new Mason();
  f.drum([0, 0.597, 0], 0.311, 1.213, basanite, 0.197, 8);
  f.drum([0, 1.236, 0], 0.136, 0.537, patina, 0.181, 8);
  for (const [y, r] of [
    [0.811, 0.284],
    [1.051, 0.217],
    [1.148, 0.206],
    [1.45, 0.327],
  ]) {
    f.drum([0, y, 0], r, 0.097, alloy, r * 0.92, 8);
    f.drum([0, y + 0.048, 0], r * 0.911, 0.021, oldGold, r * 0.953, 8);
  }
  f.drum([0, 1.508, 0], 0.272, 0.114, dark, 0.395, 8);
  f.drum([0, 1.817, 0], 0.202, 0.546, [1, 0.273, 0.043, 0.6], 0.23, 8);
  f.drum([0, 2.168, 0], 0.416, 0.196, patina, 0.151, 8);
  f.drum([0, 2.137, 0], 0.367, 0.038, oldGold, 0.33, 8);
  f.drum([0, 2.397, 0], 0.107, 0.298, copper, 0.024, 8);
  for (let k = 0; k < 4; k++) {
    const a = (k * tau) / 4;
    f.wire(
      [
        radial(0.327, 1.54, a),
        radial(0.258, 1.668, a),
        radial(0.268, 1.991, a),
        radial(0.376, 2.116, a),
      ],
      0.034,
      alloy,
      5,
    );
    f.wire(
      [radial(0.142, 2.25, a), radial(0.411, 2.106, a), radial(0.536, 2.28, a)],
      (t) => 0.038 * (1 - t) + 0.013,
      copper,
      6,
    );
    f.wire(
      [radial(0.196, 0.949, a), radial(0.26, 1.253, a), radial(0.362, 1.491, a)],
      0.037,
      copper,
      5,
    );
    f.drum(radial(0.392, 1.994, a), 0.026, 0.143, amber, 0.01, 6);
  }
  return f.finish();
}

function haze(site: Site, spots: Float32Array[]): Update {
  const row = site.add("halo", plane(), spots);
  let lastX = Infinity,
    lastZ = Infinity;
  return ([x, , z]) => {
    if (x === lastX && z === lastZ) return;
    lastX = x;
    lastZ = z;
    for (const model of spots) {
      const dx = x - model[12],
        dz = z - model[14],
        d = Math.hypot(dx, dz);
      const length = -model[9];
      const c = d ? dz / d : 1,
        s = d ? dx / d : 0;
      model[0] = c * length;
      model[2] = -s * length;
      model[4] = s;
      model[6] = c;
    }
    row.revision++;
  };
}

function layout() {
  const posts: { base: Vec3; glass: Vec3; height: number }[] = [];
  function post(base: Vec3, height: number) {
    const [x, y, z] = base;
    posts.push({ base, height, glass: [x, y + height * 1.817, z] });
  }
  for (const side of [-1, 1])
    for (const z of [-26.851, -21.033, 22.194, 27.853])
      post([side * 6.492, 0, z], z < 0 ? 1.128 : 0.974);
  for (const { r, z } of courts)
    for (let i = 0; i < 12; i++) {
      const p = radial(r + 0.532, 0, ((i + 0.5) * tau) / 12, z);
      if (Math.abs(p[0]) > 7.13) post(p, 0.906);
    }
  return posts;
}
export const lanternPosts: Readonly<ReturnType<typeof layout>> = layout();

export function lamps(site: Site) {
  const posts: Float32Array[] = [],
    spots: Float32Array[] = [];
  function light(p: Vec3, size: number) {
    spots.push(transform(p, [Math.PI / 2, 0, 0], [size, 1, size]));
  }
  for (const { base, height, glass } of lanternPosts) {
    posts.push(transform(base, zero, [1, height, 1]));
    light(glass, 3.334);
  }
  for (const side of [-1, 1]) {
    for (const [z, h] of gates) light([span * side, 9.797 * h, z], 6.412);
    light([17.496 * side, 16.092, 74.193], 7.72);
  }
  site.add("bronze", lamp(), posts);
  return haze(site, spots);
}
