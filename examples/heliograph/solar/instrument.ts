import { transform } from "@crystal/geometry";
import {
  across,
  amber,
  ceramic,
  coal,
  concrete,
  elevation,
  Frame,
  hub,
  iron,
  ivory,
  orange,
  origin,
  polar,
  ramp,
  type Site,
  steel,
  tau,
  type Update,
  yaw,
} from "./frame.ts";

function forks(site: Site) {
  const f = new Frame();
  for (const s of [-1, 1]) {
    const arm = s * 212;
    f.hull(
      [
        [-4, 274 * s, 0, 101, 157],
        [19, 274 * s, 0, 101, 157],
        [43, 266 * s, 0, 86, 143],
      ],
      concrete,
    );
    f.hull(
      [
        [40, 266 * s, 0, 79, 135],
        [176, 223 * s, 0, 51, 74],
        [286, arm, 0, 26, 50],
        [365, arm, 0, 24, 47],
      ],
      iron,
    );
    for (const front of [-1, 1]) {
      f.hull(
        [
          [42, 271 * s, front * 85, 74, 44],
          [82, 253 * s, front * 79, 66, 43],
          [189, 227 * s, front * 56, 41, 29],
          [305, arm, front * 34, 20, 13],
          [356, arm, front * 28, 19, 11],
        ],
        ivory,
      );
      f.hull(
        [
          [92, 257 * s, front * 120, 58, 8],
          [116, 252 * s, front * 113, 54, 8],
        ],
        orange,
      );
    }
    f.drum([arm, 368, 0], 50, 44, iron, 50, 52, across);
    f.drum([s * 234, 368, 0], 45, 5, ceramic, 45, 52, across);
    f.drum([s * 238, 368, 0], 32, 6, orange, 30, 52, across);
    f.drum([s * 241, 368, 0], 22, 8, coal, 22, 48, across);
    f.drum([s * 186, 368, 0], 22, 34, steel, 22, 48, across);
  }
  site.add(f.finish(), [transform(origin, [0, yaw, 0])]);
}

function barrel() {
  const f = new Frame();
  f.hoop(117, 21, 0, 57, coal);
  f.hoop(109, 11, 4, 42, steel);
  f.hoop(132, 17, 25, 12, ceramic);
  f.hoop(151, 14, 25, 8, iron);
  f.hoop(155, 11, -26, 11, ivory);
  f.hoop(109, 2, 25, 2, amber);
  f.hoop(168, 5, -3, 45, ceramic);
  const count = 48;
  for (let j = 0; j < count; j++) {
    const a = (j * tau) / count;
    f.block(polar(153, a), [42, 7, 51], iron, 0, [0, 0, a]);
    f.block(polar(160, a, 31), [28, 17, 8], j % 12 < 2 ? orange : ivory, 1, [0, 0, a]);
    f.block(polar(121, a, 30), [15, 12, 4], steel, 0, [0, 0, a]);
    f.pipe([polar(159, a, 24), polar(160, a + tau / count, -25)], 2.5, steel);
  }
  return f.finish();
}
export function instrument(site: Site): Update {
  forks(site);
  const axis = transform(hub),
    row = site.add(barrel(), [axis]);
  let last = NaN;
  return (_, __, active) => {
    const pitch = -0.443 + (elevation + 0.443) * ramp(active, 0.11, 0.87);
    if (last === pitch) return;
    last = pitch;
    axis.set(transform(hub, [pitch, yaw, 0]));
    row.revision++;
  };
}
