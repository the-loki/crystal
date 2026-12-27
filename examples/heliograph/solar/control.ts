import { lathe, surface, transform, type Vec3 } from "@crystal/geometry";
import {
  amber,
  ceramic,
  coal,
  concrete,
  Frame,
  frost,
  glass,
  iron,
  ivory,
  orange,
  type Site,
  solarSite,
  steel,
  tau,
  type Update,
} from "./frame.ts";

function mast(f: Frame) {
  f.drum([0, -68, 0], 38, 13, concrete, 32);
  f.drum([0, -45, 0], 22, 37, ivory, 16);
  f.drum([0, -26, 0], 18, 5, orange);
  f.drum([0, -21, 0], 17, 8, iron, 33);
  for (let j = 0; j < 8; j++) {
    const a = (tau * j) / 8;
    const p = (r: number, y: number): Vec3 => [r * Math.sin(a), y, r * Math.cos(a)];
    f.beam(p(28, -65), p(20, -28), 3.41, 7.13, steel);
    f.beam(p(31, -63), p(31, -18), 2, 2.4, iron);
    f.beam(p(31, -17), p(19, -38), 1.9, 3.1, ceramic);
    f.beam(p(21, -38), p(32, -43), 2.3, 3.9, steel);
    f.block(p(31, -51), [5.12, 6.77, 5.4], orange, 0, [0, a, 0]);
    f.pipe([p(33, -46), p(33, -23), p(29, -18)], 1.26, steel);
    for (let i = 0; i < 5; i++) {
      const y = -42 + i * 4.54;
      f.drum(p(33, y), 1.56, 0.76, i % 2 ? iron : orange, 1.56, 8);
    }
    f.block(p(33.67, -49), [3.11, 1.47, 1.4], amber, 0, [0, a, 0]);
  }
}
function observatory(f: Frame) {
  f.drum([0, -13, 0], 33, 8, glass, 36, 48);
  f.drum([0, -17.03, 0], 37, 1.46, iron, 36, 48);
  f.drum([0, -7, 0], 37, 4, ceramic, 36, 48);
  f.drum([0, -4.4, 0], 35, 1.6, amber, 35, 64);
  f.drum([0, -2.14, 0], 36, 3.28, iron, 34, 96);
  f.add(
    lathe(
      [
        [32, -1.2],
        [34, -0.47],
        [33.68, 0],
      ],
      96,
      coal,
    ),
  );
  for (let i = 0; i < 32; i++) {
    const a = (tau * i) / 32;
    const p = (r: number, y: number): Vec3 => [r * Math.sin(a), y, r * Math.cos(a)];
    f.beam(p(33, -17), p(37, -9), 0.97, 2.09, iron);
    f.block(p(36, -5.76), [1.6, 5.24, 3.27], steel, 0, [0, a, 0]);
    if (i % 4 === 0) {
      f.block(p(37, -8), [7.9, 2.24, 3.42], orange, 0, [0, a, 0]);
      f.block(p(38.72, -8), [5.4, 1.14, 0.42], frost, 0, [0, a, 0]);
      f.block(p(36, -15.41), [8, 1.93, 4.3], iron, 0, [0, a, 0]);
      f.pipe([p(37.4, -14.6), p(37.6, -11.3), p(36.9, -9.6)], 0.43, steel);
    }
  }
}

export function control(site: Site): Update {
  const f = new Frame();
  mast(f);
  observatory(f);
  const center = transform(solarSite);
  site.add(f.finish(), [center]);
  const pad = site.add(
    surface(96, 1, (u, v) => [-33.68 * v * Math.sin(tau * u), 0, 33.68 * v * Math.cos(tau * u)]),
    [center],
    1405,
  );
  return (_, __, active) => {
    const panel = pad.instances[0];
    if (panel.parameter === active) return;
    panel.parameter = active;
    pad.revision++;
  };
}
