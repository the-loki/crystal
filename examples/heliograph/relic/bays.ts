import { type Color, surface, transform } from "@crystal/geometry";
import type { HeightAt } from "../flight/terrain.ts";
import { blocks, pitch } from "./plots.ts";
import {
  ash,
  bone,
  cement,
  chalk,
  Frame,
  iron,
  jade,
  ore,
  rust,
  sea,
  sides,
  slate,
  world,
  type Yard,
  yaw,
} from "./yard.ts";

function loggia(enclosed: boolean) {
  const f = new Frame();
  f.block([0, 0.32, 1.74], [10.74, 0.65, 4.47], bone);
  f.block([0, 0.97, 3.88], [10.77, 1.02, 0.31], enclosed ? sea : rust);
  f.block([-1.46, 0.93, 4.13], [4.28, 0.67, 0.24], enclosed ? jade : bone);
  f.block([0, 1.74, 3.83], [10.51, 0.143, 0.193], ash);
  for (const s of sides) {
    f.block([s * 5.01, 1.12, 2.07], [0.38, 1.28, 3.58], slate);
    f.block([s * 4.99, 2.19, 3.68], [0.228, 3.44, 0.21], ore);
    f.block([s * 2.67, 1.43, 3.84], [0.198, 0.69, 0.198], ash);
  }
  if (enclosed) {
    f.block([0, 3.99, 1.94], [10.9, 0.32, 4.76], iron, 0, [0.084, 0, 0]);
    f.block([2.88, 2.54, 3.94], [4.47, 2.45, 0.29], [0.611, 0.418, 0.217, 0.4]);
    f.block([5.06, 2.21, 1.96], [0.31, 3.27, 3.68], jade);
    f.block([-1.3, 1.91, 3.9], [1.95, 1.68, 0.22], chalk, 0, [0.053, 0.054, 0.19]);
  } else {
    f.block([2.83, 3.77, 1.92], [4.83, 0.22, 4.1], chalk, 0, [0.257, 0, 0.024]);
    f.block([-2.41, 3.82, 2.19], [5.85, 0.24, 4.53], rust, 0, [0.24, 0, 0]);
    f.block([-2.45, 3.1, 4.23], [5.89, 0.51, 0.19], ore);
    f.beam([-4.92, 1.68, 3.66], [-4.92, 3.8, 0.32], 0.169, 0.143, ash);
    f.block([-2.84, 1.36, 2.58], [1.83, 1.68, 1.42], bone);
    f.drum([3.54, 1.3, 2.47], 0.639, 1.67, sea, 0.704, 7);
  }
  return f.finish();
}

type Lot = ReturnType<typeof blocks>[number];
function fins(f: Frame, { u, v, w, d, style, base, top, n }: Lot) {
  const center = (base + top) * 0.5,
    h = top - base;
  const trim: Color = [ore, rust, ash, chalk, sea, jade, bone][style];
  for (const sign of sides) {
    const side = u + sign * w * 0.5;
    const z = v + sign * d * 0.5;
    if (n >= 10 || style === 1) {
      const x = u + sign * w * 0.394;
      f.block([x, center, z], [3.47, h - 0.72, 5.81], trim);
      f.block([x - 0.27, center - 0.31, z + sign * 2.81], [1.33, h - 0.77, 1.57], slate);
      f.block([side, center, v + sign * d * 0.269], [4.84, h + 0.51, 3.84], bone);
    }
    for (const j of sides) {
      f.block([u + w * 0.196 * j, center, z], [1.09, h - 0.24, 4.22], n > 15 ? bone : trim);
      if (style % 2 === 1) f.block([side, center, v + j * d * 0.147], [3.48, h - 1, 0.947], trim);
    }
  }
}

function distantPorch(enclosed: boolean) {
  const f = new Frame();
  // Only the projecting sill, fascia and sloping top read across the valley.
  f.add(surface(1, 1, (u, v) => [10.72 * u - 5.36, 0.29 + 1.16 * v, 3.97], enclosed ? sea : rust));
  f.add(surface(1, 1, (u, v) => [10.72 * u - 5.36, 0.12, 4.02 * v], bone));
  if (enclosed) {
    f.add(surface(1, 1, (u, v) => [10.9 * u - 5.45, 3.96 + v * 0.37, 4.31 * (1 - v)], iron));
    f.add(surface(1, 1, (u, v) => [0.65 + 4.47 * u, 1.42 + v * 2.32, 3.94], bone));
  } else {
    f.add(surface(1, 1, (u, v) => [5.85 * u - 5.34, 3.39 + v * 1.12, 4.39 * (1 - v)], rust));
    f.add(surface(1, 1, (u, v) => [4.83 * u + 0.41, 3.38 + v * 1.03, 3.9 * (1 - v)], chalk));
  }
  return f.finish();
}

export function porches(yard: Yard, fine = true) {
  const open: Float32Array[] = [],
    blind: Float32Array[] = [];
  for (const { u, v, d, w, n, style, base } of blocks(yard.heightAt)) {
    if (v < -700 || u < 290 || u > 1340) continue;
    const s = v < -430 ? 1 : -1;
    const scale = w / 64;
    for (let i = 1; i < n - 1; i++) {
      if ((i + style) % 5 === 0 && s > 0) continue;
      const key = Math.abs(u * 31 + i * 13 + style * 7);
      if (key % 5 === 3 || key % 13 < 3) continue;
      const wing = s > 0 ? (style % 2 === 1 ? 1 : -1) : key % 11 > 6 ? 1 : -1;
      const x = u + (key % 6 < 2 ? 0 : wing * 18.37) * scale;
      const m = transform(
        world(x, base + i * pitch, v + s * d * 0.5),
        [0, yaw + (s < 0 ? Math.PI : 0), 0],
        [scale, 1, 1],
      );
      (key % 7 < 3 ? blind : open).push(m);
    }
  }
  const mesh = fine ? loggia : distantPorch;
  const variant = fine ? 2111 : 2113;
  yard.add(mesh(true), blind, variant);
  yard.add(mesh(false), open, variant);
}

export function supports(f: Frame, lot: Lot, heightAt: HeightAt) {
  fins(f, lot);
  const { u, v, w, d } = lot;
  let lo = lot.lo;
  for (const side of sides) {
    const [a, , b] = world(u + w * 0.364 * side, 0, v + d * 0.5 + 10.9);
    lo = Math.min(lo, Math.floor(heightAt(a, b)) - 6);
  }
  plinth(f, { ...lot, lo });
}

// Old service entrances sit below the occupied floors, recessed between
// battered buttresses that widen as they run down the escarpment.
function plinth(f: Frame, { u, v, base, d, w, style, lo }: Lot) {
  if (base - lo < 33) return;
  const z = v + d * 0.5 + 2.5;
  const h = base - lo;
  const col = style % 2 === 1 ? rust : jade;
  f.block([u, base - 5.61, z], [w + 5.1, 3.23, 3.56], bone);
  f.block([u, base - 7.19, z + 0.52], [w + 5.4, 1.02, 3.11], col);
  f.block([u, base - 15.42, z], [w * 0.57, 12.61, 1.17], iron);
  for (const s of sides) {
    const x = u + s * w * 0.364;
    f.beam([x, lo, z + 5.36], [x, base - 2, z], 4.29, 6.14, style % 3 === 1 ? slate : bone);
    f.block([x, base - 9, z + 1.21], [7.71, 9.24, 6.41], ash);
    f.block([x, base - 8, z + 4.21], [5.61, 4.37, 1.87], col);
    f.block([u + s * w * 0.149, base - 17, z + 0.46], [w * 0.214, 9.89, 1.25], slate);
    if (h > 46) {
      const y = base - h * 0.5;
      const x = u + s * (w * 0.5 + 2);
      f.block([x, y, v + d * 0.18], [4.13, h + 0.31, 5.77], cement);
      f.block([x, y, v - d * 0.17], [5.63, h - 0.61, 8.44], slate);
      f.block([x, base - 5, v], [4.21, 6, d + 1.12], ash);
    }
  }
  if (h > 52) {
    f.block([u, base - 26, z + 1.1], [w + 5.4, 4.01, 4.86], cement);
    f.block([u, base - 23.91, z + 2.87], [w + 5.6, 1.07, 2], ore);
    f.block([u, base - 13, z + 1.63], [w * 0.641, 1.44, 3.2], col);
  }
}
