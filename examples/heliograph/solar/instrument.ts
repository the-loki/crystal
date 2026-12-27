import { transform } from "@crystal/geometry";
import { corona } from "./corona.ts";
import {
  amber,
  ceramic,
  coal,
  elevation,
  Frame,
  hub,
  iron,
  ivory,
  orange,
  polar,
  ramp,
  type Site,
  steel,
  tau,
  type Update,
  yaw,
} from "./frame.ts";
import { forks } from "./mount.ts";
import { shutter } from "./shutter.ts";

function barrel() {
  const f = new Frame();
  f.hoop(117, 21, 0, 57, coal);
  f.hoop(109, 11, 4, 42, steel);
  f.hoop(132, 17, 25, 12, ceramic);
  f.hoop(151, 14, 25, 8, iron);
  f.hoop(155, 11, -26, 11, ivory);
  f.hoop(108.6, 2.4, 25, 2, amber);
  f.hoop(168, 5, -3, 45, ceramic);
  f.hoop(99, 10, 1, 17, iron);
  f.hoop(96, 5, -9, 5, amber);
  f.hoop(101, 4, -17, 8, steel);
  f.hoop(94, 12, -26, 11, coal);
  f.hoop(93, 3, -31, 4, orange);
  f.hoop(143, 2, 32, 3, steel);
  f.hoop(167.4, 7.6, -26, 3, iron);
  f.hoop(172, 2, -19, 6, orange);
  f.hoop(171, 5, 17.55, 5, iron);
  const count = 48;
  for (let j = 0; j < count; j++) {
    const a = (j * tau) / count;
    f.block(polar(153, a), [42, 7, 49.6], iron, 0, [0, 0, a]);
    f.block(polar(107, a, -21), [23, 7, 12], steel, 0, [0, 0, a]);
    f.block(polar(107, a, -29), [18, 4, 7], j % 3 ? iron : orange, 0, [0, 0, a]);
    f.block(polar(94, a, -8), [4, 9, 37], iron, 0, [0, 0, a]);
    f.block(polar(91, a, -7), [2, 6, 21], j % 6 === 0 ? amber : steel, 0, [0, 0, a]);
    f.block(polar(160, a, 31), [28, 17, 8], j % 12 < 2 ? orange : ivory, 1, [0, 0, a]);
    if (j % 4 < 3) {
      f.block(polar(162, a, 35.7), [21, 13, 2.42], iron, 0.51, [0, 0, a]);
      f.block(polar(162, a, 36.9), [18, 8, 1.22], j % 12 < 2 ? orange : steel, 0, [0, 0, a]);
      f.block(polar(164, a, 37.67), [7, 4, 1.2], coal, 0, [0, 0, a]);
    } else {
      f.block(polar(159, a, 35.1), [27, 3.9, 2.6], amber, 0, [0, 0, a]);
    }
    f.block(polar(121, a, 30), [15, 12, 4], steel, 0, [0, 0, a]);
    f.pipe([polar(159, a, 24), polar(160, a + tau / count, -25)], 2.5, steel);
  }
  for (const [first, n] of [
    [3, 13],
    [23, 3],
    [31, 9],
  ]) {
    for (let i = 0; i < n; i++) {
      const j = i + first,
        a = (j * tau) / count;
      const edge = Math.min(i + 1, n - i);
      const depth = 28 + Math.min(edge - 1, 3) * 7.1;
      f.block(polar(177, a), [11, 22, depth * 1.9], iron, 1.13, [0, 0, a]);
      f.block(polar(183, a), [6, 19, depth * 2], j % 9 < 2 ? orange : ceramic, 0.67, [0, 0, a]);
      f.block(polar(180, a, depth), [7, 15, 2.8], steel, 0, [0, 0, a]);
      f.block(polar(179, a, depth + 1.8), [3, 12, 1.4], j % 8 ? coal : amber, 0, [0, 0, a]);
    }
  }
  return f.finish();
}
export function instrument(site: Site, axis: Float32Array): Update {
  forks(site);
  const row = site.add(barrel(), [axis]);
  const adjust = shutter(site, axis),
    unfold = corona(site, axis);
  let last = NaN;
  return (_, __, active, eclipse) => {
    const pitch = -0.443 + (elevation + 0.443) * ramp(active, 0.11, 0.87);
    if (last !== pitch) {
      last = pitch;
      axis.set(transform(hub, [pitch, yaw, 0]));
      row.revision++;
    }
    adjust(pitch, active, eclipse);
    unfold(pitch, active * eclipse);
  };
}
