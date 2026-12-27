import type { Collider } from "../flight/terrain.ts";
import type { Build } from "./lift.ts";
import {
  across,
  ash,
  axial,
  bone,
  cement,
  Frame,
  iron,
  jade,
  ochre,
  ore,
  rust,
  sea,
  sides,
  slate,
  world,
  type Yard,
  yaw,
} from "./yard.ts";

const chimneys = [
  [674, 510, 260, 438, 14.1],
  [704, 611, 113, 306, 10.5],
  [778, 566, 114, 278, 9.2],
] as const;

export function switchyard(add: Build) {
  // Three elevations follow the former intake pumps up the draw.
  add([727, 12, 185], [87, 46, 100], cement);
  add([728, 104, 300], [30, 33, 45], cement);
  add([705, 44, 162], [38, 20, 36], sea);
  add([744, 44, 162], [35, 20, 36], sea);
  add([727, 17, 250], [111, 87, 45], slate);
  add([731, 47, 306], [99, 75, 81], bone);
  add([731, 86, 305], [108, 7, 86], ore);
  add([733, 53, 400], [171, 91, 134], slate);
  add([704, 117, 386], [94, 54, 131], cement);
  add([704, 148, 389], [102, 13, 139], sea);
  add([767, 113, 415], [67, 36, 94], ore);
  add([755, 98, 551], [128, 52, 232], cement);
  add([760, 158, 492], [67, 82, 78], bone);
  add([724, 207, 489], [108, 19, 65], ash);
  add([677, 177, 508], [52, 201, 111], slate);
  add([676, 277, 504], [67, 34, 127], bone);
  add([674, 301, 507], [53, 23, 90], jade);
  add([564, 292, 483], [224, 12, 35], ore);
  add([452, 325, 494], [72, 216, 83], cement);
  add([449, 425, 503], [86, 29, 72], ochre);
  add([450, 351, 687], [64, 166, 60], slate);
  add([433, 434, 690], [113, 28, 59], bone);
  add([451, 410, 592], [33, 16, 209], ore);
  add([451, 365, 600], [17, 96, 26], slate);
  for (const v of [484, 650]) add([746, 118, v], [186, 32, 34], slate);
}
export function plantHulls(hulls: Collider[]) {
  hulls.push({ center: world(704, 161, 389), size: [94, 16, 124], yaw });
  hulls.push({ center: world(760, 158, 605), size: [40, 75, 40], yaw });
  for (const [x, z, lo, hi, r] of chimneys)
    hulls.push({ center: world(x, (lo + hi) / 2, z), size: [r * 1.96, hi - lo, r * 1.96], yaw });
  hulls.push({ center: world(562, 306, 483), size: [215, 20, 34], yaw });
  hulls.push({ center: world(451, 426, 592), size: [34, 18, 207], yaw });
}

function flues(f: Frame) {
  for (const [x, z, lo, hi, r] of chimneys) {
    f.drum([x, (lo + hi) / 2, z], r, hi - lo, cement, r * 0.71, 18);
    for (let j = 0; j < 3; j++) {
      const y = hi - 24 - j * 28;
      const w = r * (0.754 + j * 0.054);
      f.drum([x, y, z], w + 1.12, 14, ore, w + 0.83, 18);
      f.drum([x, y - 7, z], w + 1.92, 2.5, ash, w + 1.92, 18);
    }
    f.drum([x, hi - 2, z], r * 0.851, 6, sea, r * 0.791, 18);
    f.drum([x, hi + 1, z], r * 0.604, 0.64, iron, r * 0.64, 18);
  }
}
function aqueduct(f: Frame) {
  for (const side of sides) {
    const z = 483 + side * 9;
    f.drum([564, 306, z], 8.2, 202, side === 1 ? jade : rust, 8.2, 18, across);
    const x = 451 + side * 8;
    f.drum([x, 426, 592], 7.3, 174, ash, 7.3, 18, axial);
    for (let i = 0; i <= 8; i++) {
      const u = 486 + i * 21.2;
      f.drum([u, 306, z], 8.94, 3.1, iron, 8.94, 14, across);
      f.drum([x, 426, 521 + i * 17], 8.51, 2.45, ore, 8.51, 14, axial);
    }
    const v = 483 + side * 17;
    for (let i = 0; i < 10; i++) {
      const x = 471 + i * 19;
      f.beam([x, i % 2 ? 280 : 301, v], [x + 19, i % 2 ? 301 : 280, v], 3.1, 3.53, jade);
    }
    f.block([564, 281, v], [171, 4.31, 5.17], slate);
    f.block([564, 298, v], [198, 2.2, 3], ochre);
    f.block([668 + side * 14, 204, 453], [9, 127, 11], jade);
    f.block([462 + side * 29, 329, 469], [7, 179, 16], ore);
    f.block([450 + side * 21, 359, 686], [5.2, 142, 68], cement);
  }
}
export function pressure(yard: Yard) {
  const f = new Frame();
  flues(f);
  aqueduct(f);
  yard.add(f.finish());
}
