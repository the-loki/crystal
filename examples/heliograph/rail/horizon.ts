import { surface, transform } from "@crystal/geometry";
import {
  chalk,
  Frame,
  glass,
  ice,
  iron,
  midnight,
  oxblood,
  sand,
  sea,
  sides,
  steel,
  wine,
  zinc,
} from "./paint.ts";
import { bays, type Terminal } from "./terminal.ts";
import { wingPoint } from "./wing.ts";
import type { Yard } from "./yard.ts";

function west(f: Frame, site: Terminal) {
  const center = -114;
  for (const s of sides) {
    const x = s * 66,
      h = site.bed(x, center, 22, 23);
    f.block([x, (h + 58) * 0.5, center], [33, 58 - h, 43], sand);
    f.block([s * 34, 109, center], [32, 78, 32], oxblood);
    for (const t of sides) {
      const z = center + t * 28;
      const wheel = new Frame();
      wheel.hoop(23.76, 4.5, 0, 6.377, wine, 24);
      for (let j = 0; j < 8; j++) {
        const a = (j * Math.PI) / 8;
        wheel.beam(
          [24 * Math.cos(a), 24 * Math.sin(a), 0],
          [-24 * Math.cos(a), -24 * Math.sin(a), 0],
          2.336,
          2.124,
          iron,
        );
      }
      f.add(wheel.finish(), [s * 34, 139, z]);
      f.block([s * 62, 110, z], [1.5, 62, 4.198], steel);
    }
  }
  f.block([0, 69, center], [171, 28, 67], wine);
  f.block([0, 70, center], [172, 7.7, 69], glass);
  f.block([0, -11, center], [178, 17, 76], iron);
  f.block([0, 18, center], [25, 316, 27], steel);
  f.block([0, 39, 0], [673, 14, 11], oxblood);
  f.block([0, 43, -58], [28, 18, 129], sand);
  f.block([0, 71, -123], [430, 15, 19], iron);
  for (const x of [-252, -181]) {
    const low = site.bed(x, -124, 31, 31);
    f.drum([x, (low + 88) / 2, -124], 25, 88 - low, sand, 27, 10);
    f.drum([x, 39, -124], 28, 23, wine, 28, 10);
  }
  const h = site.bed(170, -124, 32, 36);
  f.block([170, (h + 45) / 2, -124], [51, 45 - h, 56], sand);
  f.block([170, 68, -124], [66, 45, 65], wine);
  f.beam([179, 70, -124], [424, site.bed(424, -124, 34, 37) + 28, -124], 22, 14, iron);
}

function east(f: Frame, site: Terminal) {
  for (const x of bays) {
    const h = site.bed(x, 0, 19, 21);
    f.block([x, -32, 0], [85, 49, 61], midnight);
    f.block([x, -34, 0], [89, 7, 63], glass);
    f.block([x, (h - 49) / 2, 0], [22, -49 - h, 26], iron);
    f.block([x, -44, 44], [34, 14, 44], iron);
    f.add(surface(4, 8, (u, v) => wingPoint(x, u * 2 - 1, v, 1), midnight));
    f.add(surface(4, 8, (u, v) => wingPoint(x, 1 - u * 2, v), midnight));
    for (let i = 0; i < 6; i++) {
      const t = i * 0.133 + 0.153;
      f.add(surface(6, 1, (u, v) => wingPoint(x, 0.74 - 1.48 * u, t + v * 0.008, -0.152), ice));
    }
    for (const s of sides) {
      for (let i = 0; i < 6; i++)
        f.beam(wingPoint(x, s, i / 6, 0.5), wingPoint(x, s, (i + 1) / 6, 0.5), 2, 4.7, chalk);
    }
  }
  const h = site.bed(0, 153, 62, 53);
  f.block([0, -45, 68], [587, 14, 19], sea);
  f.drum([0, (h + 42) / 2, 153], 59, 42 - h, iron, 22, 14);
  f.drum([0, 49, 153], 30, 20, iron, 62, 16);
  f.drum([0, 78, 153], 54, 40, midnight, 56, 16);
  f.drum([0, 58, 153], 62, 6, chalk, 62, 16);
  for (let i = 0; i < 20; i++) {
    const a = i * Math.PI * 0.1;
    f.block([59 * Math.cos(a), 74, 153 + 59 * Math.sin(a)], [2.643, 27.554, 2.548], zinc);
  }
  f.drum([0, 94, 153], 61, 7, sea, 61, 16);
  f.drum([0, 98, 153], 61, 3, ice, 61, 16);
  f.drum([0, 131, 153], 28, 58, steel, 12, 10);
  f.drum([0, 181, 153], 5, 46, zinc, 3, 6);
}

// Substitute an entire station together so its towers, platforms and
// moving equipment never switch representations on separate frames.
export function horizon(yard: Yard, site: Terminal): Yard {
  const point = site.base();
  const range = 1790;
  const f = new Frame();
  for (const { x, z, foot } of site.pylons)
    f.block([x, (foot + 20) / 2, z], [12, 20 - foot, 12], sand);
  f.block([0, -4.6, 0], [712, 8, site.half * 2], site.dark);
  for (const c of bays) f.block([c, 24.7, 0], [138, 14, 41], site.west ? wine : chalk);
  if (site.west) west(f, site);
  else east(f, site);
  yard.add(f.finish(), [{ model: transform(point) }], {
    kind: 2299,
    from: range,
    range: 14000,
    shadow: false,
  });
  return {
    ...yard,
    add(data, items, opts = {}) {
      yard.add(
        data,
        items,
        (opts.range ?? Infinity) > range ? { ...opts, range, center: point } : opts,
      );
    },
  };
}
