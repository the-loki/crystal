import { lathe, transform, type Vec3 } from "@crystal/geometry";
import { receiver } from "./field.ts";
import {
  amber,
  ceramic,
  coal,
  concrete,
  Frame,
  iron,
  ivory,
  orange,
  ramp,
  type Site,
  steel,
  tau,
  type Update,
  windowpane,
  zero,
} from "./frame.ts";

function spine(f: Frame) {
  f.drum([0, -311, 0], 57, 31, concrete, 48, 12);
  f.drum([0, -298, 0], 49, 11, iron, 47, 12);
  f.drum([0, -163, 0], 37, 263, ceramic, 16, 24);
  f.drum([0, -91, 0], 22, 15, orange, 21.6, 24);
  for (let i = 0; i < 8; i++) {
    const a = (tau * i) / 8;
    const p = (r: number, h: number): Vec3 => [Math.sin(a) * r, h, Math.cos(a) * r];
    f.pipe(
      [p(44, -294), p(32, -256), p(22, -130), p(22, -45)],
      i % 2 ? 2 : 3.24,
      i % 2 ? steel : iron,
      8,
    );
    if (i % 2) continue;
    f.beam(p(40, -297), p(36, -208), 3.1, 3.4, orange);
    f.beam(p(36, -208), p(23, -131), 3.6, 4.1, steel);
    f.block(p(36, -208), [7.1, 6.84, 10], iron, 0, [0, a, 0]);
  }
  for (const h of [-241, -178, -86, -54]) {
    const r = 24 - 0.078 * (h + 40);
    f.drum([0, h, 0], r, 3, iron, r, 24);
    f.drum([0, h + 2, 0], r + 0.81, 1.27, ivory, r + 0.81, 24);
  }
  f.drum([0, -37, 0], 22, 12, steel, 39, 32);
  f.drum([0, -33, 0], 40, 5, windowpane, 41, 32);
  f.drum([0, -29, 0], 42, 3.17, ivory, 42, 32);
  f.drum([0, -27, 0], 37, 1.05, orange, 37, 32);
  f.drum([0, 24, 0], 10, 108, coal, 10, 24);
  for (let i = 0; i < 12; i++) {
    const a = (tau * i) / 12;
    const p = (r: number, h: number): Vec3 => [Math.sin(a) * r, h, Math.cos(a) * r];
    f.beam(p(23, -52), p(39, -32), 1.7, 2.14, steel);
    f.block(p(39, -33), [2.61, 11, 6.38], iron, 0, [0, a, 0]);
    f.drum(p(39, -26), 0.71, 1.6, amber, 0.74, 8);
  }
}

function head(f: Frame) {
  f.drum([0, 78, 0], 29, 4.7, iron, 29, 32);
  f.drum([0, 81, 0], 30, 2.82, ceramic, 28, 32);
  f.drum([0, 84, 0], 21, 3.41, steel, 14, 32);
  for (let i = 0; i < 6; i++) {
    const a = (tau * i) / 6,
      x = Math.sin(a),
      z = Math.cos(a);
    f.drum([x * 25, 87, z * 25], 0.51, 12, orange, 0.39, 6);
    f.drum([x * 25, 93, z * 25], 0.72, 1.3, amber, 0.78, 6);
    f.drum([x * 12, 87, z * 12], 1.9, 11, iron, 1.73, 8);
    f.drum([x * 12, 93, z * 12], 2.3, 2.11, steel, 2.1, 8);
  }
  f.drum([0, 102, 0], 1.7, 42, steel, 0.57, 12);
  f.drum([0, 123, 0], 1.24, 3.28, amber, 0.87, 12);
}

function shield() {
  const f = new Frame();
  f.add(
    lathe(
      [
        [22, -23.7],
        [25, -23.7],
        [27, -21],
        [27, 21],
        [25, 23.7],
        [22, 23.7],
      ],
      36,
      ivory,
    ),
  );
  for (const y of [-21, 0, 21]) {
    f.add(
      lathe(
        [
          [22, y - 2],
          [28, y - 2],
          [28, y + 2],
          [22, y + 2],
        ],
        36,
        y ? iron : orange,
      ),
    );
  }
  for (let i = 0; i < 12; i++) {
    const a = (tau * i) / 12;
    const p = (y: number): Vec3 => [27 * Math.sin(a), y, 27 * Math.cos(a)];
    f.block(p(0), [1.7, 42, 3.32], steel, 0, [0, a, 0]);
    f.block(p(0), [4.66, 9.12, 4.52], iron, 0, [0, a, 0]);
    f.block(p(0), [1.11, 5.28, 4.97], amber, 0, [0, a, 0]);
  }
  return f.finish();
}

export function collector(site: Site): Update {
  const f = new Frame();
  spine(f);
  head(f);
  site.add(f.finish(), [transform(receiver)]);
  const shutter = transform(receiver);
  const hood = site.add(shield(), [shutter]);
  const face = new Frame();
  face.drum(zero, 20, 51, coal, 20, 48);
  const core = site.add(face.finish(), [transform(receiver)], 1403);
  let angle = NaN,
    last = NaN;
  return (_, __, active, eclipse) => {
    const open = ramp(active, 0.08, 0.65);
    if (angle !== open) {
      angle = open;
      shutter[13] = receiver[1] + open * 51;
      hood.revision++;
    }
    const heat = ramp(active, 0.32, 0.998) * (1 - 0.912 * eclipse);
    if (heat !== last) {
      last = heat;
      core.instances[0].emissive = 14 * heat;
      core.revision++;
    }
  };
}
