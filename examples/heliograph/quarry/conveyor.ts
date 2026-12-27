import { transform, type Vec3 } from "@crystal/geometry";
import type { Instance } from "@crystal/renderer";
import {
  amber,
  ash,
  black,
  chalk,
  Draft,
  iron,
  ochre,
  red,
  sides,
  teal,
  warning,
} from "./draft.ts";
import { walkway } from "./equipment.ts";
import { quarrySite } from "./terrain.ts";
import type { Yard } from "./yard.ts";

// Local XZ, absolute elevation. The long crossings span the two turns of the road.
export const transferLine: readonly Vec3[] = [
  [-238, 131, 152],
  [-270, 153, 269],
  [-307, 177, 402],
  [-326, 190, 470],
  [-363, 214, 601],
  [-405, 232, 688],
  [-389, 256, 848],
  [-377, 273, 963],
  [-365, 292, 1090],
  [-353, 310, 1209],
  [-344, 329, 1336],
  [-314, 350, 1462],
  [-284, 371, 1592],
  [-257, 390, 1708],
  [-217, 418, 1878],
  [-203, 428, 1939],
  [-176, 447, 2054],
  [-263, 465, 2229],
];
const span = 120;
const stand = 75;

function girder() {
  const d = new Draft();
  d.block([0, -3, span / 2], [16.51, 3.19, span], ash);
  d.block([0, 0.12, span / 2], [11.67, 3.17, span - 0.4], black);
  d.block([0, 1.74, span / 2], [10.17, 0.316, span - 0.6], [0.24, 0.109, 0.073, 8 / 16]);
  for (const s of sides) {
    d.block([s * 7.22, 1.31, span / 2], [1.59, 10.41, span - 0.6], teal);
    d.block([s * 8.11, 5.46, span / 2], [1.31, 2.18, span - 1], chalk);
    d.block([s * 8.26, -3.31, span / 2], [1.64, 2.62, span - 1], ochre);
    for (let i = 0; i < 12; i++) {
      const p = (n: number): Vec3 => [8.48 * s, n % 2 ? 5.16 : -3.71, (span * n) / 12];
      d.beam(p(i), p(i + 1), 0.86, ash, 1.13);
    }
  }
  return d.mesh();
}

function walkwayMesh() {
  const d = new Draft();
  walkway(d, [10.36, -0.53, 0], [10.36, -0.53, span], 3.37);
  for (let i = 0; i < 12; i++) {
    const z = 5 + i * 10;
    d.block([9.73, -1.71, z], [4.94, 1.91, 0.871], iron);
    d.block([-9.17, 0.33, z], [2.43, 4.18, 3.73], i % 3 ? iron : ochre);
    d.block([-9.17, 2.63, z], [2.87, 0.51, 4.04], ash);
    if (i % 4 === 0) {
      d.block([9, 3.86, z], [0.51, 5.91, 0.51], iron);
      d.block([9.63, 6.88, z], [1.88, 1.03, 1.31], amber);
    }
  }
  return d.mesh();
}

function support() {
  const d = new Draft();
  d.block([0, 2.61, 0], [27.82, 8.84, 21.12], iron);
  d.block([0, stand - 6.67, 0], [24, 6.77, 16.23], red);
  for (const e of sides) {
    for (const s of sides) {
      d.beam([10.86 * e, 3, 7.66 * s], [7.08 * e, stand - 6, 5.93 * s], 2.03, chalk, 2.49);
      d.block([10.86 * e, 9.68, 7.66 * s], [4.12, 10.4, 4.16], ash);
      d.block([10.86 * e, 13.34, 7.66 * s], [4.24, 2.83, 4.27], warning);
    }
    for (let i = 0; i < 5; i++) {
      const front = (n: number): Vec3 => [
        (n % 2 ? -1 : 1) * (10.81 - 0.73 * n),
        8 + 11.94 * n,
        e * (7.61 - 0.34 * n),
      ];
      const side = (n: number): Vec3 => [
        e * (10.81 - 0.73 * n),
        8 + 11.94 * n,
        (n % 2 ? -1 : 1) * (7.61 - 0.34 * n),
      ];
      d.beam(front(i), front(i + 1), 1.13, teal);
      d.beam(side(i), side(i + 1), 1.31, iron);
    }
  }
  return d.mesh();
}

function switchHouse() {
  const d = new Draft();
  d.block([0, 1.23, 0], [24.89, 15.63, 20.84], teal);
  d.block([0, 9.37, 0], [28.56, 2.43, 24.79], iron);
  d.block([0, 4.17, 0], [25.83, 4.68, 22.52], chalk);
  d.block([0, 10.84, 0], [21.27, 4.18, 16.36], ash);
  for (const s of sides) {
    d.block([s * 12.81, 4.82, 0], [1.81, 2.49, 18.77], black);
    d.block([s * 12.81, 8.19, 0], [2.57, 0.86, 21.91], red);
    d.block([s * 13.51, 11.58, 0], [1.13, 2.86, 1.17], amber);
    for (let n = 0; n < 6; n++)
      d.block([s * 13.66, 4.82, n * 3.02 - 7.52], [0.437, 2.61, 0.476], iron);
  }
  return d.mesh();
}

export function conveyors(yard: Yard) {
  const [cx, , cz] = quarrySite;
  const racks: Instance[] = [],
    piers: Instance[] = [],
    houses: Instance[] = [];
  for (const [i, [x, y, z]] of transferLine.entries()) {
    const next = transferLine[i + 1] ?? transferLine[i - 1];
    const dx = next[0] - x,
      dy = next[1] - y,
      dz = next[2] - z;
    const yaw = Math.atan2(dx, dz);
    const anchor: Vec3 = [cx + x, y, cz + z];
    if (i + 1 < transferLine.length) {
      const pitch = -Math.atan2(dy, Math.hypot(dx, dz));
      racks.push({
        model: transform(anchor, [pitch, yaw, 0], [1, 1, Math.hypot(dx, dy, dz) / span]),
      });
    }
    const p = yard.ground(x, z);
    piers.push({ model: transform(p, [0, yaw, 0], [1, (y - p[1]) / stand, 1]) });
    houses.push({ model: transform(anchor, [0, yaw, 0]) });
  }
  yard.add(girder(), racks);
  yard.add(support(), piers);
  yard.add(switchHouse(), houses);
  yard.add(walkwayMesh(), racks, { range: 1740 });
}
