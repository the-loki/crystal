import type { Vec3 } from "@crystal/renderer";
import {
  type Build,
  bronze,
  dark,
  glass,
  green,
  iron,
  ivory,
  shade,
  tag,
  tau,
  terra,
  white,
  wood,
} from "./build.ts";

export function planter(b: Build, x: number, y: number, z: number, width: number, petals: Vec3) {
  b.block(x, y, z, width, 0.25, 0.36, terra, tag.stone);
  b.block(x, y + 0.106, z, width + 0.064, 0.069, 0.42, shade(terra, 1.35), tag.stone);
  if (!b.near) {
    b.block(x, y + 0.25, z, width + 0.06, 0.2, 0.38, green, tag.leaf);
    return;
  }
  const count = Math.ceil(width * 7);
  for (let i = 0; i < count; i++) {
    const u = x + width * ((i + 0.33) / count - 0.5);
    const top = y + 0.18 + 0.069 * Math.sin(i * 7.24 + x);
    const r = 0.094 + 0.041 * Math.cos(i * 5.74);
    const offset = z + 0.125 * Math.sin(i * 5.42);
    for (let j = 0; j < 3; j++) {
      const a = 2.46 * j + i * 1.57;
      const py = y + 0.136 + 0.211 * Math.cos(a + x);
      const edge: Vec3 = [u + 0.078 * Math.cos(a), py, z + 0.235 + 0.058 * Math.sin(a)];
      const above: Vec3 = [u, y + 0.171, offset];
      const tint = shade(green, 0.98 + 0.38 * Math.sin(i * 4.735 + j * 0.97));
      b.quad(
        [edge[0] - 0.014, edge[1], edge[2]],
        [edge[0] + 0.014, edge[1], edge[2]],
        [u - 0.081, above[1], offset],
        [u + 0.081, above[1], offset],
        tint,
        tag.leaf,
      );
    }
    b.lathe(
      u,
      offset,
      [
        [top - 0.22, 0.014],
        [top, r * 1.34],
        [top + 0.168, 0.014],
      ],
      5,
      shade(green, 1 + 0.3 * Math.cos(i * 3.78)),
      tag.leaf,
    );
    const h = top + 0.066 + 0.095 * Math.cos(i * 2);
    for (let j = 0; j < 4; j++) {
      const a = i * 2.41 + j * 1.571;
      const r = 0.057 + 0.014 * Math.cos(a * 2.73);
      const hue = shade(petals, 1.02 + 0.5 * Math.cos(j * x + i + a * 0.71));
      const middle: Vec3 = [u, h + 0.041, offset + 0.119];
      const petal = (angle: number, length: number): Vec3 => [
        u + Math.cos(angle) * length,
        h + 0.041 + Math.sin(angle) * length,
        offset + 0.153,
      ];
      b.quad(
        middle,
        petal(a - 0.584, r),
        petal(a + 0.584, r),
        petal(a, r * 1.591),
        hue,
        tag.flower,
      );
    }
    b.lathe(
      u,
      offset + 0.068,
      [
        [h - 0.04, 0.025],
        [h + 0.03, 0.068],
        [h + 0.073, 0.007],
      ],
      4,
      shade(petals, 1.13 + 0.22 * Math.sin(i * 3.846)),
      tag.flower,
    );
  }
}

export function railing(b: Build, x: number, y: number, z: number, w: number, h = 0.84) {
  b.block(x, y + h, z, w, 0.048, 0.052, iron, tag.iron);
  b.block(x, y + 0.12, z, w, 0.035, 0.044, iron, tag.iron);
  const n = Math.max(2, Math.round(w / (b.near ? 0.17 : 0.42)));
  for (let i = 0; i <= n; i++) {
    const u = x + w * (i / n - 0.5);
    if (b.near) b.beam([u, y, z], [u, y + h, z], 0.025, iron, tag.iron);
    else b.panel(u, y + h * 0.5, z, 0.042, h, iron, tag.iron);
    if (b.near && i % 4 === 2)
      b.arch(u, y + h * 0.54, z + 0.019, 0.114, 0.019, iron, tag.iron, true);
  }
}

function balcony(b: Build, x: number, y: number, w: number, greenery: boolean, flowers: Vec3) {
  b.block(x, y - 0.1, 0.483, w, 0.18, 1.09, ivory, tag.marble);
  if (b.far) return;
  railing(b, x, y, 1, w - 0.14);
  for (const sign of [-1, 1]) {
    const ux = x + sign * (w * 0.5 - 0.072);
    b.block(ux, y + 0.84, 0.5, 0.046, 0.048, 1, iron, tag.iron);
    b.block(ux, y + 0.45, 0.27, 0.028, 0.84, 0.028, iron, tag.iron);
    if (!b.near) continue;
    b.block(ux, y + 0.45, 0.57, 0.028, 0.84, 0.028, iron, tag.iron);
    b.beam(
      [ux - sign * 0.26, y - 0.312, 0.02],
      [ux - sign * 0.26, y - 0.191, 0.71],
      0.11,
      ivory,
      tag.marble,
    );
  }
  if (greenery) planter(b, x, y + 0.77, 1.063, w * 0.47, flowers);
}

function shutter(b: Build, x: number, y: number, z: number, w: number, h: number, color: Vec3) {
  b.block(x, y, z, w, h, 0.054, color, tag.blind);
  if (!b.near) return;
  b.panel(x, y, z + 0.029, w - 0.081, h - 0.17, shade(color, 0.81), tag.blind);
  for (const k of [-1, 1]) b.panel(x, y + 0.315 * h * k, z + 0.032, w, 0.044, iron, tag.iron);
}

export function windowBay(
  b: Build,
  x: number,
  y: number,
  width: number,
  tall: boolean,
  color: Vec3,
  key: number,
) {
  const h = tall ? 2.16 : 1.66;
  const center = y + (tall ? 1.21 : 1.35);
  if (!b.near) {
    b.panel(x, center, 0.016, width + 0.61, h + 0.22, color, tag.window);
    if (!b.far)
      b.block(x, center - h * 0.5 - 0.05, 0.092, width + 0.26, 0.092, 0.35, ivory, tag.marble);
    return;
  }
  b.block(x, center, 0.018, width + 0.237, h + 0.206, 0.137, ivory, tag.marble);
  b.panel(x, center, 0.09, width + 0.03, h, dark, tag.dark);
  b.panel(x, center, 0.093, width - 0.115, h - 0.16, glass, tag.glass);
  b.panel(x, center, 0.099, 0.041, h - 0.05, ivory, tag.wood);
  b.panel(x, center + 0.1, 0.1, width - 0.042, 0.05, ivory, tag.wood);
  b.block(x, center + h * 0.5 + 0.101, 0.069, width + 0.45, 0.132, 0.268, white, tag.marble);
  b.block(x, center - h * 0.5 - 0.08, 0.081, width + 0.366, 0.116, 0.287, white, tag.marble);
  for (const side of [-1, 1]) {
    const closed = (key + (side > 0 ? 1 : 0)) % 9 === 1;
    const w = closed ? width * 0.48 : width * 0.395;
    const u = x + side * (closed ? width * 0.25 : width * 0.78);
    shutter(b, u, center, 0.136, w, h + 0.072, color);
  }
}

export function upper(
  b: Build,
  storeys: number,
  bays: number,
  width: number,
  blinds: Vec3,
  key: number,
  front: boolean,
  hotel = false,
) {
  const cell = width / bays;
  for (let j = 1; j < storeys; j++) {
    const y = j * 3.17;
    const terrace = front && hotel && !b.far;
    if (terrace) balcony(b, 0, y + 0.11, width - 0.29, false, terra);
    for (let i = 0; i < bays; i++) {
      const x = cell * (i + 0.5) - width * 0.5;
      const n = key * 13 + i * 5 + j * 3;
      const porch = front && (j === 1 || n % 4 === 2) && !b.far;
      windowBay(b, x, y, Math.min(1.32, cell * 0.4), porch || hotel, blinds, n);
      if (porch && !terrace)
        balcony(
          b,
          x,
          y + 0.101,
          2.32,
          n % 3 !== 1,
          n % 4 === 1 ? [0.9, 0.044, 0.213] : [0.78, 0.016, 0.039],
        );
      if (terrace && n % 4 !== 2) planter(b, x, y + 0.89, 1.07, 1.16, [0.86, 0.057, 0.133]);
      if (front && j === storeys - 1 && n % 4 === 3 && !b.far)
        awning(b, x, y + 2.51, 2.45, 0.91, blinds);
    }
  }
}

export function awning(b: Build, x: number, y: number, w: number, d: number, tint: Vec3) {
  const bottom = y - d * 0.363;
  const l = x - w * 0.5,
    r = x + w * 0.5;
  b.quad([l, bottom, d], [r, bottom, d], [l, y, 0.04], [r, y, 0.04], tint, tag.stripes);
  b.panel(x, bottom - 0.083, d, w, 0.166, tint, tag.stripes);
  if (!b.near) return;
  for (let i = 0; i < 11; i++) {
    const mid = l + (w * (i + 0.5)) / 11;
    const edge = i % 2 ? tint : white;
    for (let j = 0; j < 4; j++) {
      const at = (t: number): Vec3 => [
        mid + ((t - 0.5) * w) / 11,
        bottom - 0.164 - Math.sin(Math.PI * t) * 0.058,
        d + 0.021,
      ];
      const a = at(j * 0.25),
        c = at(j * 0.25 + 0.25);
      b.quad(
        a,
        c,
        [a[0], bottom - 0.158, d + 0.021],
        [c[0], bottom - 0.158, d + 0.021],
        edge,
        tag.shade,
      );
    }
  }
  for (const sign of [-1, 1]) {
    const u = x + sign * (w * 0.5 - 0.096);
    b.beam([u, y - 0.034, 0.066], [u, bottom, d], 0.038, iron, tag.iron);
    b.beam([u, y - 1.04, 0.066], [u, bottom, d * 0.84], 0.036, iron, tag.iron);
  }
}

export function lantern(b: Build, x: number, y: number) {
  b.block(x, y, 0.311, 0.042, 0.044, 0.63, iron, tag.iron);
  b.lathe(
    x,
    0.566,
    [
      [y - 0.75, 0.026],
      [y - 0.629, 0.148],
      [y - 0.291, 0.198],
    ],
    5,
    [0.97, 0.625, 0.236],
    tag.gold,
  );
  b.lathe(
    x,
    0.566,
    [
      [y - 0.334, 0.227],
      [y - 0.174, 0.056],
      [y, 0.019],
    ],
    6,
    iron,
    tag.iron,
  );
}

export function shops(b: Build, width: number, key: number, accent: Vec3, slot: number) {
  const bays = 3;
  const unit = width / bays;
  for (let i = 0; i < bays; i++) {
    const x = unit * (i - 1);
    const w = unit * 0.78;
    b.panel(x, 1.29, 0.013, w, 2.59, dark, tag.dark);
    if (b.far) continue;
    b.panel(x, 1.245, 0.019, w - 0.14, 2.41, glass, i === 1 ? tag.glass : tag.studio);
    if (i !== 1 && b.near) {
      b.block(x, 0.223, 0.325, w * 0.864, 0.248, 0.43, terra, tag.stone);
      for (const k of [-1, 1])
        b.block(x + k * w * 0.36, 0.31, 0.234, 0.089, 0.419, 0.565, iron, tag.iron);
    }
    b.block(x, 0.107, 0.173, w, 0.215, 0.47, ivory, tag.marble);
    for (const k of [-1, 1]) {
      b.block(x + k * w * 0.49, 1.366, 0.076, 0.116, 2.75, 0.229, ivory, tag.marble);
      b.panel(x + k * w * 0.151, 1.331, 0.04, 0.053, 2.594, wood, tag.wood);
    }
    b.panel(x, 2.09, 0.046, w, 0.071, wood, tag.wood);
    if (i === 1) {
      b.block(x, 2.783, 0.109, w + 0.62, 0.481, 0.267, shade(accent, 0.31), tag.wood);
      b.panel(x, 2.786, 0.247, w + 0.407, 0.488, [1, 1, 1], tag.sign, slot);
      if (!b.near) continue;
      for (const sign of [-1, 1])
        b.block(x, 2.786 + sign * 0.249, 0.248, w + 0.537, 0.026, 0.033, bronze, tag.gold);
      if (key % 2 === 0) {
        const u = x + 1.352;
        b.block(u, 0.696, 0.842, 0.774, 0.988, 0.075, wood, tag.wood);
        b.panel(u, 0.696, 0.885, 0.683, 0.873, [0.031, 0.048, 0.033], tag.menu);
        for (const side of [-1, 1]) {
          b.beam(
            [u + side * 0.343, 1.18, 0.838],
            [u + side * 0.343, -0.028, 0.941],
            0.057,
            wood,
            tag.wood,
          );
          b.beam(
            [u + side * 0.343, 1.18, 0.826],
            [u + side * 0.343, -0.028, 0.48],
            0.053,
            wood,
            tag.wood,
          );
        }
      }
      b.panel(x, 0.388, 0.049, w - 0.086, 0.337, wood, tag.wood);
      b.block(x + 0.268, 1.222, 0.067, 0.036, 0.322, 0.051, bronze, tag.gold);
      for (const k of [-1, 1]) lantern(b, x + k * (w * 0.5 + 0.133), 2.49);
    } else {
      awning(b, x, 2.886, w + 0.322, 1.741, accent);
      planter(b, x, 0.356, 0.44, w * 0.838, key % 2 ? [0.97, 0.183, 0.115] : [0.883, 0.027, 0.221]);
    }
  }
}

export function parasol(b: Build, x: number, z: number, y: number, tint: Vec3, r = 1.44) {
  b.block(x, y + 1.36, z, 0.064, 2.72, 0.064, wood, tag.wood);
  for (let i = 0; i < 10; i++) {
    const a = (i * tau) / 10,
      c = ((i + 1) * tau) / 10;
    const p = (t: number, radius: number, h: number): Vec3 => [
      x + Math.cos(t) * radius,
      y + h,
      z + Math.sin(t) * radius,
    ];
    const shade = i % 2 ? tint : white;
    b.quad(p(a, 0.041, 2.781), p(c, 0.041, 2.781), p(a, r, 2.29), p(c, r, 2.29), shade, tag.wood);
    b.quad(p(c, r, 2.13), p(a, r, 2.13), p(c, r, 2.29), p(a, r, 2.29), shade, tag.wood);
  }
  if (!b.near) return;
  b.lathe(
    x,
    z,
    [
      [y + 0.81, 0.04],
      [y + 0.82, 0.581],
      [y + 0.906, 0.58],
      [y + 0.91, 0.035],
    ],
    12,
    white,
    tag.marble,
  );
  for (const sign of [-1, 1]) {
    b.block(x + sign * 0.86, y + 0.47, z, 0.428, 0.072, 0.476, tint, tag.wood);
    b.block(x + sign * 1.075, y + 0.756, z, 0.047, 0.596, 0.468, tint, tag.wood);
    for (const k of [-1, 1])
      b.block(x + sign * 0.86, y + 0.23, z + k * 0.19, 0.062, 0.46, 0.069, iron, tag.iron);
  }
}
