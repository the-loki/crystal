import { type Color, transform, type Vec3 } from "@crystal/geometry";
import type { Collider, HeightAt } from "../flight/terrain.ts";
import { supports } from "./bays.ts";
import type { Build } from "./lift.ts";
import { blocks, pitch } from "./plots.ts";
import { cistern, serviceFloor, skeleton } from "./scars.ts";
import {
  ash,
  bone,
  cement,
  chalk,
  districtMeshes,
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

const plaster = [bone, cement, chalk, cement, slate, bone, cement] as const;
const blackglass: Color = [0.025, 0.049, 0.051, 0.6];

export function cisternHulls(heightAt: HeightAt, hulls: Collider[]) {
  for (const { u, w, v, d, top, tanks } of blocks(heightAt)) {
    if (tanks)
      hulls.push({
        center: world(u - w * 0.21, top + 7, v - d * 0.139),
        size: [w * 0.4, 14, d * 0.31],
        yaw,
      });
  }
}
export function settlement(heightAt: HeightAt, add: Build) {
  for (const { u, v, w, d, lo, base, top, style, stripped } of blocks(heightAt)) {
    add([u, (lo + base) * 0.5, v], [w + 4, base - lo + 1, d + 5], slate);
    add([u, (top + base) * 0.5, v], [w, top - base, d], plaster[style]);
    if (stripped) {
      const h = (stripped + 0.56) * pitch;
      add([u - w * 0.24, top + h * 0.5, v - d * 0.054], [w * 0.43, h, d * 0.63], ash);
      add([u + w * 0.19, top + h * 0.22, v - d * 0.29], [w * 0.46, h * 0.44, d * 0.27], slate);
    } else {
      add(
        [u + w * 0.22, top + 2.5 + style * 0.5, v - d * 0.116],
        [w * 0.232, 5 + style, 11.8],
        ash,
      );
    }
  }
}

function floor() {
  const f = new Frame();
  f.block([0, 2.8, 0], [55, 2.87, 37.42], blackglass);
  f.block([0, 2.8, 0], [65.3, 2.55, 28], blackglass);
  f.block([0, 0.33, 0], [65.5, 0.5, 38.3], cement);
  return f.finish();
}

function roof() {
  const f = new Frame();
  f.block([0, 0.32, 0], [65.8, 0.74, 37.7], iron);
  f.block([0, 0.73, 0], [62.8, 0.42, 35.2], ash);
  for (const sign of sides) {
    f.block([sign * 30.7, 1.37, 0], [1.2, 1.23, 35.5], cement);
    f.block([0, 1.37, sign * 17], [62, 1.23, 1.1], cement);
  }
  return f.finish();
}

function staircase(f: Frame, u: number, v: number, base: number, size: Vec3, style: number) {
  const [w, h, d] = size;
  const col = [sea, ore, jade, rust, ash, iron, ochre][style];
  f.block([u, base + h * 0.5, v], [w + 0.83, h - 0.37, d + 0.8], col);
  f.block([u, base + h - 1, v], [w + 1.13, 2.1, d + 1.1], chalk);
}

export function terraces(yard: Yard) {
  const cages = new Map<number, Float32Array[]>(),
    tanks = [],
    services = [],
    ceilings = [],
    storeys = [];
  const streets = districtMeshes();
  for (const lot of blocks(yard.heightAt)) {
    const { u, v, w, d, base, n, top, style, stripped, tanks: hasTanks } = lot;
    const matrix = (y: number) => transform(world(u, y, v), [0, yaw, 0], [w / 64, 1, d / 36]);
    if (stripped) {
      const models = cages.get(stripped) ?? [];
      models.push(matrix(top));
      cages.set(stripped, models);
    } else {
      ceilings.push(matrix(top));
      if (hasTanks) tanks.push(matrix(top));
    }
    for (let i = 0; i < n; i++) {
      const m = matrix(base + i * pitch);
      storeys.push(m);
      if (i > 0 && (i + style) % 5 === 0) services.push(m);
    }
    const f = streets.at(u, v);
    supports(f, lot, yard.heightAt);
    const stripe = (style % 2 ? -1 : 1) * w * 0.275;
    const h = top - base;
    f.block([u, base + 0.7, v], [w + 6.2, 1.7, d + 6.3], ash);
    f.block([u + stripe, base + h / 2, v + d / 2], [7, h + 2, 5.6], style % 2 ? ore : jade);
    f.block(
      [u + stripe, base + h / 2, v + d / 2 + 2.8],
      [2.44, h - 0.5, 1.9],
      style === 1 ? ochre : iron,
    );
    if (!stripped) {
      staircase(f, u + w * 0.22, v - d * 0.116, top, [w * 0.232, 5 + style, 11.8], style);
      f.block([u + w * 0.21, top + 3.4, v + d * 0.23], [w * 0.279, 5, 6], style % 2 ? iron : slate);
    }
    if (n > 15) {
      f.block([u, top - 8, v], [w + 4, 3.5, d + 5], style % 2 ? ore : ochre);
      f.block([u, top - 12, v], [w + 2.1, 3.3, d + 4], sea);
    }
  }
  for (const [n, models] of cages) yard.add(skeleton(n), models, 2103);
  yard.add(cistern(), tanks, 2103);
  yard.add(serviceFloor(), services, 2103);
  yard.add(floor(), storeys, 2103);
  yard.add(roof(), ceilings, 2103);
  streets.upload(yard, 2103);
}
