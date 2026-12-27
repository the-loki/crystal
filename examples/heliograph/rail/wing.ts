import { surface, transform, type Vec3 } from "@crystal/geometry";
import type { Collider } from "../flight/terrain.ts";
import { chalk, Frame, ice, iron, midnight, saffron, sea, sides, steel, zinc } from "./paint.ts";
import { bays, type Terminal } from "./terminal.ts";
import type { Yard } from "./yard.ts";

export function wingPoint(c: number, u: number, t: number, face = 0): Vec3 {
  const inner = Math.abs(c) < 150;
  const lead = t * t;
  const width = 66.7 - 21.5 * lead;
  const x = c + u * width - Math.sign(c) * 21.4 * lead;
  const y = 29.137 + 6.61 * t + (inner ? 44 : 22) * lead + (1 - u * u) * (1.971 + 3.146 * t);
  return [x, y + face * (6.317 - 2.979 * t), 18.413 - 109 * t];
}

export function wingBoxes({ base }: Terminal) {
  const out: Collider[] = [];
  for (const c of bays) {
    for (let i = 0; i < 6; i++) {
      const lo = i / 6,
        hi = (i + 1) / 6;
      const [x, y, z] = wingPoint(c, -1, lo);
      const [end] = wingPoint(c, 1, lo);
      const [, top, tail] = wingPoint(c, 0, hi, 1);
      out.push({
        center: base((x + end) / 2, (y + top - 1.649) / 2, (z + tail) / 2),
        size: [end - x + 2.014, top - y + 4.294, z - tail + 1.872],
      });
    }
  }
  return out;
}

function shell(f: Frame, c: number) {
  const p = (u: number, t: number, l: number) => wingPoint(c, 2 * u - 1, t, l);
  f.add(surface(12, 24, (u, v) => p(u, v, 1), chalk));
  f.add(surface(12, 24, (u, v) => p(1 - u, v, 0), midnight));
  f.add(surface(12, 1, (u, v) => p(u, 0, v), sea));
  f.add(surface(12, 1, (u, v) => p(u, 1, 1 - v), zinc));
  f.add(surface(24, 1, (u, v) => p(0, u, 1 - v), steel));
  f.add(surface(24, 1, (u, v) => p(1, u, v), steel));
  for (const side of sides) {
    const wing = side * 0.611;
    for (let i = 0; i < 18; i++) {
      f.beam(
        wingPoint(c, wing, i / 18, -0.161),
        wingPoint(c, wing, (i + 1) / 18, -0.161),
        2.776,
        2.182,
        zinc,
      );
      f.beam(
        wingPoint(c, side, i / 18, 0.55),
        wingPoint(c, side, (i + 1) / 18, 0.55),
        1.481,
        2.662,
        sea,
      );
    }
  }
  for (let i = 0; i < 12; i++) {
    const u = i / 6 - 1;
    f.beam(wingPoint(c, u, 1, 0.363), wingPoint(c, u + 1 / 6, 1, 0.363), 1.117, 1.729, sea);
  }
}

function veins(f: Frame, c: number) {
  for (const s of sides) {
    const u = s * 0.82;
    f.add(surface(1, 22, (v, t) => wingPoint(c, u + 0.137 * v, 0.056 + t * 0.907, 1.032), sea));
    f.add(
      surface(
        1,
        22,
        (v, t) => wingPoint(c, u - 0.071 + 0.037 * v, 0.056 + t * 0.907, 1.049),
        saffron,
      ),
    );
    f.block(wingPoint(c, u, 0.957, 1.161), [2.356, 4.016, 2.621], iron);
    f.block(wingPoint(c, u, 0.957, 1.862), [2.413, 1.045, 2.731], ice);
  }
  for (let i = 0; i < 10; i++) {
    const a = -0.673 + i * 0.136;
    f.add(surface(1, 20, (v, t) => wingPoint(c, a + 0.12 * v, 0.143 + t * 0.803, 1.044), midnight));
  }
  for (let j = 0; j < 6; j++) {
    const t = j * 0.133 + 0.153;
    for (let i = 0; i < 8; i++) {
      const u = i / 4 - 1;
      f.beam(wingPoint(c, u, t, -0.102), wingPoint(c, u + 0.25, t, -0.102), 1.287, 1.836, iron);
      if (i !== 0 && i !== 7)
        f.beam(wingPoint(c, u, t, -0.299), wingPoint(c, u + 0.25, t, -0.299), 0.847, 0.653, ice);
    }
  }
}

export function wings(yard: Yard, site: Terminal) {
  const layer = new Frame(),
    trim = new Frame();
  for (const c of bays) {
    shell(layer, c);
    veins(trim, c);
  }
  const items = [{ model: transform(site.base()) }];
  yard.add(layer.finish(), items, { kind: 2270, range: 14630 });
  yard.add(trim.finish(), items, { kind: 2271, range: 3370, shadow: false });
}
