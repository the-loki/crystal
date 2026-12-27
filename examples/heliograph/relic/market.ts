import { type Color, surface, transform, type Vec3 } from "@crystal/geometry";
import type { Collider } from "../flight/terrain.ts";
import { trade } from "./goods.ts";
import { storefront } from "./kiosk.ts";
import { ice, pearl, warm } from "./lamps.ts";
import {
  amber,
  ash,
  bone,
  Frame,
  iron,
  jade,
  melt,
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

const cinnabar: Color = [0.811, 0.102, 0.028, 0.1];
const flax: Color = [0.88, 0.667, 0.388, 0.1];
const indigo: Color = [0.046, 0.23, 0.237, 0.1];
const saffron: Color = [0.975, 0.441, 0.053, 0.1];
// West edge, width, pole height, ridge difference, dyed canvas.
const sheets = [
  [621, 22, 272, 6, cinnabar],
  [648, 21, 269, -3, flax],
  [676, 37, 278, 8, saffron],
  [724, 14, 271, -6, indigo],
  [743, 21, 268, -4, cinnabar],
  [779, 34, 275, 8, flax],
  [818, 25, 269, 4, cinnabar],
  [859, 29, 273, -8, indigo],
] as const;
type Sheet = (typeof sheets)[number];

// Tie the high corners across the diagonal. The other two poles stand at
// different heights. Each edge bows under tension between the cable eyes.
function point([x, w, y, tilt]: Sheet, u: number, v: number): Vec3 {
  const a = u * (1 - u) * 4,
    b = v * (1 - v) * 4;
  const low = tilt < 0 ? 1 - u : u;
  const drop = Math.abs(tilt) * (low + v - 2 * low * v);
  const fold = Math.sin((u * 3.7 + v * 0.61) * Math.PI) * a * b * 0.33;
  return [
    x + u * w + 1.8 * (1 - 2 * u) * b,
    y - drop - 1.85 * a - 1.41 * b + fold,
    -185.71 + 21.45 * v + 1.94 * (1 - 2 * v) * a,
  ];
}

// Trade, street position, setback and the two dimensions reclaimed between poles.
const stalls = [
  [0, 627.43, -182.36, 0.98, 1.04],
  [1, 656.88, -182.1, 1.18, 0.87],
  [2, 683.02, -182.16, 1.04, 0.959],
  [0, 695.73, -182.39, 1.15, 1.13],
  [1, 706.71, -182.97, 0.85, 0.88],
  [2, 731.12, -182.77, 1.1, 1.16],
  [0, 752.52, -182.09, 0.91, 0.938],
  [1, 770.36, -182.52, 0.97, 1.07],
  [0, 789.62, -182.68, 1.19, 0.92],
  [2, 806.17, -182.25, 0.93, 1.07],
  [1, 827.83, -182.61, 1.26, 1.11],
  [2, 851.55, -182.08, 1.02, 0.916],
  [0, 878.34, -182.91, 1.13, 1.04],
] as const;

export function marketHulls(hulls: Collider[]) {
  for (const [, x, z, w, h] of stalls) {
    hulls.push({
      center: world(x, 252 + 2.58 * h, z + 0.84),
      size: [10.15 * w, 5.32 * h, 8.98],
      yaw,
    });
  }
  for (const sheet of sheets) {
    const [x, w] = sheet;
    for (const i of [0, 1])
      for (const j of [0, 1]) {
        const [u, y, v] = point(sheet, i, j);
        hulls.push({ center: world(u, (y + 254) * 0.5, v), size: [1.45, y - 250, 1.45], yaw });
        let top = y,
          low = y;
        for (const a of [0, 0.25, 0.5])
          for (const b of [0, 0.25, 0.5]) {
            const h = point(sheet, i * 0.5 + a, j * 0.5 + b)[1];
            top = Math.max(top, h);
            low = Math.min(low, h);
          }
        hulls.push({
          center: world(x + w * (i + 0.5) * 0.5, (top + low) * 0.5, -180.41 + j * 10.71),
          size: [w * 0.5, top - low + 0.82, 10.86],
          yaw,
        });
      }
  }
}

function pavilion(f: Frame, sheet: Sheet) {
  const [, , y, , col] = sheet;
  f.add(surface(12, 9, (u, v) => point(sheet, u, v), col));
  for (const i of [0, 1])
    for (const j of [0, 1]) {
      const [x, h, z] = point(sheet, i, j);
      f.drum([x, (h + 253) * 0.5, z], 0.47, h - 250, ash, 0.217, 6);
      f.drum([x, 253.62, z], 0.93, 3.71, ore, 0.656, 6);
      f.drum([x, h + 0.2, z], 0.56, 0.77, y > 275 ? ochre : jade, 0.62, 6);
      f.block([x, h + 1.18, z], [0.42, 0.64, 0.42], bone);
      const brace = j ? -1 : 1;
      f.beam([x, 255.3, z], [x, 252, z + brace * 2.12], 0.37, 0.29, iron);
    }
  for (const i of [0, 1]) {
    const rope = Array.from({ length: 7 }, (_, j) => point(sheet, i, j / 6));
    f.pipe(rope, 0.135, sea, 4);
    f.pipe(
      Array.from({ length: 7 }, (_, j) => point(sheet, j / 6, i)),
      0.129,
      rust,
      4,
    );
  }
}

function counter(style: number, fine: boolean) {
  const f = new Frame(),
    col = [rust, jade, ochre][style];
  f.block([0, 0.19, 0], [9.81, 0.51, 6.84], slate);
  f.block([0, 2.41, -2.38], [9.42, 4.73, 1.23], ash);
  f.block([0, 4.51, 0], [10.38, 0.31, 7.54], col, 0, [0.134, 0, 0]);
  f.block([0, 3.91, 3.51], [10.44, 0.82, 0.46], col);
  for (const s of sides) {
    f.block([s * 4.42, 2.21, 0.34], [0.31, 4.11, 5.01], col);
    f.block([s * 4.47, 2.16, 3.12], [0.26, 3.99, 0.26], ore);
    f.block([s * 3.66, 3.87, 3.81], [0.83, 0.51, 0.2], bone);
  }
  if (fine) {
    storefront(f, style);
    trade(f, style);
  }
  if (style === 1) {
    f.block([0, 2.27, 2.71], [8.67, 3.93, 0.42], [0.27, 0.24, 0.22, 0.4]);
    f.beam([-3.66, 0.62, 2.97], [4.17, 3.71, 2.97], 0.24, 0.59, ore);
    f.beam([-3.66, 3.77, 3.1], [2.97, 0.46, 3.1], 0.23, 0.71, ash);
    f.block([3.2, 0.94, 3.19], [1.76, 1.23, 1.76], bone, 0, [0, 0.15, 0]);
    return f.finish();
  }
  for (const y of [1.97, 3.16]) f.block([0, y, -1.46], [8.87, 0.25, 1.13], bone);
  f.block([-1.28, 0.93, 2.36], [6.43, 1.22, 1.29], col);
  f.block([-1.31, 1.55, 2.41], [6.63, 0.22, 1.62], bone);
  for (let j = 0; j < 6; j++) {
    const k = (j + style) % 3;
    f.block([-3.49 + j * 0.73, 1.87, 2.41], [0.62, 0.49, 0.92], [ash, jade, ore][k], 0, [
      0.02,
      0.117 * j,
      0.01,
    ]);
    f.drum([j - 2.49, 2.4, -1.37], 0.26, 0.91, [jade, ochre, bone][k], 0.31, 6);
  }
  if (!style) {
    f.block([3.12, 1.34, 1.82], [1.63, 2.29, 1.46], sea);
    f.block([3.12, 1.62, 2.57], [1.14, 1.18, 0.22], ash);
    f.drum([3.26, 2.75, 1.86], 0.63, 1.37, ore, 0.51, 7);
  } else {
    f.block([2.65, 2.72, 3.18], [3.67, 2.35, 0.21], [0.134, 0.31, 0.28, 0.4]);
    f.drum([3.34, 0.92, 3], 0.74, 1.57, ochre, 0.73, 7);
  }
  return f.finish();
}

function lanterns(yard: Yard, f: Frame, fine: boolean) {
  const lantern = new Frame();
  for (const [i, sheet] of sheets.entries()) {
    const [x, w] = sheet;
    const y = 259.5 + (i % 3) * 0.31;
    const glow = i % 4 === 3 ? melt : amber;
    function line(t: number): Vec3 {
      return [x + w * t, y + (t - 0.5) ** 2 * 10, -164.26];
    }
    f.pipe(
      Array.from({ length: 9 }, (_, j) => line(j / 8)),
      0.095,
      iron,
      4,
    );
    const n = Math.ceil(w / 5);
    for (let i = 0; i < n; i++) {
      const [u, h, z] = line((i + 0.5) / n);
      f.block([u, h - 0.41, z], [0.113, 0.97, 0.125], ash);
      lantern.drum([u, h - 1.23, z], 0.32, 0.97, glow, 0.49, 7);
      if (fine) {
        f.drum([u, h - 0.73, z], 0.54, 0.18, ore, 0.28, 7);
        f.drum([u, h - 1.79, z], 0.31, 0.22, iron, 0.38, 7);
      }
    }
    yard.lamp([x + w * 0.5, y - 2.13, -166.76], i % 4 === 3 ? ice : i % 3 === 2 ? pearl : warm, 34);
  }
  const row = yard.add(lantern.finish(), undefined, 2107);
  row.castShadow = false;
  yard.animate((_time, active, _craft, darkness) => {
    const lamp = row.instances[0],
      intensity = 0.061 + darkness * (0.731 + active * 0.389);
    if (lamp.emissive === intensity) return;
    lamp.emissive = intensity;
    row.revision++;
  });
}

export function awnings(yard: Yard) {
  const f = new Frame();
  for (const sheet of sheets) {
    f.add(surface(6, 5, (u, v) => point(sheet, u, v), sheet[4]));
    for (const i of [0, 1])
      for (const j of [0, 1]) {
        const [x, h, z] = point(sheet, i, j);
        f.block([x, (h + 253) * 0.5, z], [0.671, h - 250, 0.671], ash);
      }
  }
  lanterns(yard, f, false);
  yard.add(f.finish(), undefined, 2112);
}

export function market(yard: Yard) {
  const f = new Frame();
  for (const sheet of sheets) pavilion(f, sheet);
  lanterns(yard, f, true);
  yard.add(f.finish(), undefined, 2112);
}

export function counters(yard: Yard, fine = true) {
  for (let i = 0; i < 3; i++) {
    const shops = stalls.filter(([style]) => style === i);
    const poses = shops.map(([, x, z, w, h]) =>
      transform(world(x, 252, z), [0, yaw, 0], [w, h, 1]),
    );
    yard.add(counter(i, fine), poses, fine ? 2115 : 2100);
    if (fine && i !== 1) {
      for (const [, x, z, w, h] of shops) {
        yard.lamp([x - 0.94 * w, 252 + 2.79 * h, z + 5.39], i ? pearl : [0.432, 0.827, 1], 7.11);
      }
    }
  }
}
