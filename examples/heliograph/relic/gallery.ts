import {
  ash,
  axial,
  bone,
  chalk,
  type Frame,
  iron,
  jade,
  ochre,
  ore,
  rust,
  sea,
  sides,
  slate,
  tau,
} from "./yard.ts";

function landing(f: Frame, x: number, y: number, d: number, w: number) {
  const z = (v: number) => 73 + d * v;
  f.block([x, y, z(56.7)], [w, 1.41, 11.54], slate);
  f.block([x, y + 0.32, z(50.73)], [w + 0.32, 0.73, 0.68], ochre);
  for (const h of [1.56, 2.52]) f.block([x, y + h, z(50.61)], [w, 0.223, 0.253], bone);
  const n = Math.ceil(w / 5.4);
  for (let i = 0; i <= n; i++) {
    const u = x - w / 2 + (w * i) / n;
    f.block([u, y + 1.51, z(50.63)], [0.27, 2.38, 0.314], rust);
    if (i % 3 === 0) f.beam([u, y - 7.6, z(62)], [u, y - 0.45, z(51)], 1.38, 1.14, ore);
  }
}

function control(f: Frame, x: number, y: number, d: number) {
  const z = (v: number) => 73 + d * v;
  landing(f, x, y, d, 42.18);
  f.block([x, y + 7.32, z(60.21)], [35.1, 14.71, 13.81], jade);
  f.block([x, y + 14.88, z(58.66)], [39.7, 2.42, 13.92], ash);
  f.block([x, y + 13.52, z(52.91)], [38.42, 0.84, 2.56], ochre);
  f.block([x, y + 4.71, z(53.18)], [36.56, 1.14, 1.82], ore);
  for (let i = 0; i < 7; i++) {
    const u = x - 14.52 + 4.84 * i;
    f.block([u, y + 9.28, z(53.28)], [4.47, 6.48, 1.12], sea);
    if ((i + Math.floor(x)) % 4 !== 0) {
      f.block(
        [u, y + 9.69, z(52.74)],
        [4.02, 5.41, 0.209],
        i < 3 ? [0.147, 0.071, 0.023, 0.5] : [0.072, 0.049, 0.021, 0.5],
      );
    }
    f.block([u, y + 10.77, z(52.61)], [4.36, 0.47, 0.39], iron);
  }
  for (const k of sides) {
    f.block([x + k * 17.62, y + 8.6, z(58.74)], [0.794, 7.34, 9.71], iron);
    f.block([x + k * 17.98, y + 9.26, z(57.85)], [0.34, 4.42, 7.17], [0.109, 0.065, 0.031, 0.5]);
    f.block([x + k * 18.19, y + 9.53, z(56.93)], [0.37, 5.48, 0.58], rust);
  }
}

function extractor(f: Frame, x: number, d: number) {
  const z = (v: number) => 73 + d * v;
  f.block([x, 74, z(60.29)], [36, 34, 7.82], slate);
  f.drum([x, 74, z(56.4)], 15.74, 3.82, ore, 15.74, 18, axial);
  f.drum([x, 74, z(54.71)], 13.96, 2.23, ochre, 13.96, 18, axial);
  f.drum([x, 74, z(53.69)], 12.83, 0.87, iron, 12.83, 18, axial);
  for (let i = 0; i < 9; i++) {
    const a = (tau * i) / 9;
    f.block(
      [x + 7.12 * Math.cos(a), 74 + 7.12 * Math.sin(a), z(53.16)],
      [10.4, 3.38, 0.57],
      jade,
      0,
      [0.28, 0, a + 0.174],
    );
  }
  f.drum([x, 74, z(52.32)], 3.66, 2.14, rust, 3.66, 12, axial);
  f.drum([x, 74, z(51.21)], 2.32, 0.59, chalk, 2.32, 9, axial);
  // Brackets bridge the guard across the impeller, clear of the vanes.
  for (const s of sides) {
    f.block([x, 74 + s * 8.8, z(50.54)], [24.84, 0.58, 0.64], ore);
    for (const k of sides)
      f.block([x + k * 11.37, 74 + s * 8.8, z(52.86)], [0.96, 0.98, 5.12], ash);
  }
  for (let i = -2; i <= 2; i++)
    f.block([x + i * 4.72, 74, z(50.71)], [0.33, 2 * Math.sqrt(197 - (4.72 * i) ** 2), 0.47], ash);
}

function stairs(f: Frame, x: number, d: number) {
  const z = 73 + 54 * d;
  for (let i = 0; i < 23; i++)
    f.block([x + i * 1.42, 54 + i * 0.947, z], [1.53, 0.971, 5.27], slate);
  for (const s of sides) {
    const v = z + s * 2.49;
    f.beam([x - 1.17, 52.12, v], [x + 32, 74.21, v], 0.57, 1.24, ore);
    f.beam([x - 0.35, 56.38, v], [x + 32, 77.85, v], 0.34, 0.43, ochre);
    for (let i = 0; i <= 7; i++)
      f.block([x + i * 4.52, 54.56 + i * 3.014, v], [0.32, 4.63, 0.336], ash);
  }
}

function apron(f: Frame, x: number, d: number) {
  const z = 73 + d * 63;
  // Long warning panels mark the gate leaves independently of signal power.
  f.block([x, 69, z], [3.47, 42.64, 19], sea);
  const dir = x > 0 ? 1 : -1;
  const u = x + dir * 1.76;
  for (const s of sides) f.block([u, 69, z + s * 8], [1.14, 42.29, 1.84], rust);
  for (let j = 0; j < 4; j++) {
    const h = 54.35 + j * 9.57;
    for (const s of sides)
      f.beam(
        [u + 0.21 * dir, h, z + s * 6.68],
        [u + 0.21 * dir, h + 5.73, z],
        0.927,
        3.42,
        j === 3 ? chalk : ochre,
      );
  }
  f.block([u, 92, z], [1.76, 4.32, 17.32], ash);
}
export function galleries(f: Frame) {
  control(f, 108, 75, 1);
  control(f, -72, 75, -1);
  stairs(f, 56, 1);
  stairs(f, -124, -1);
  extractor(f, -28, 1);
  extractor(f, 163, -1);
  landing(f, 164, 55, -1, 49.33);
  landing(f, -28, 55, 1, 43.72);
  for (const d of sides) {
    apron(f, 274.77, d);
    apron(f, -154.77, d);
  }
}
