import { type Color, surface, type Vec3 } from "@crystal/geometry";
import { coal, Frame, iron, ivory, orange, steel } from "../solar/frame.ts";

export function crown(x: number) {
  const t = x / 26;
  return 20.917 - 2.322 * t * t - 7.482 * t ** 6;
}

const enamel: Color = [0.196, 0.324, 0.334, 0.9];
const pavement: Color = [0.417, 0.421, 0.412, 0.9];
const pane: Color = [0.018, 0.104, 0.134, 0.7];

// Build a watertight curved shell by sweeping the same section across all six faces.
export function arch(
  d: Frame,
  left: number,
  right: number,
  z: number,
  depth: number,
  lo: number,
  hi: number,
  paint: Color,
) {
  const n = Math.max(1, Math.ceil(right - left));
  const pt = (u: number, v: number, t: number): Vec3 => {
    const x = left + u * (right - left);
    return [x, crown(x) + lo + v * (hi - lo), z + (t - 0.5) * depth];
  };
  for (const j of [0, 1]) {
    d.add(surface(n, 1, (u, v) => pt(u, j, j ? 1 - v : v), paint));
    d.add(surface(n, 1, (u, v) => pt(j ? u : 1 - u, v, j), paint));
    d.add(surface(1, 1, (u, v) => pt(j, u, j ? v : 1 - v), paint));
  }
}

export function skin() {
  const d = new Frame();
  for (const left of [-26.891, 3.191]) {
    const right = left < 0 ? -3.191 : 26.891;
    arch(d, left, right, 54, 52.814, -0.794, -0.3, iron);
    for (let j = 0; j < 8; j++) {
      const z = 31.043 + j * 6.539;
      arch(d, left, right, z, 6.45, -0.3, 0.19, j === 0 || j === 7 ? ivory : pavement);
    }
  }
  arch(d, -3.214, 3.214, 54, 50, 0.031, 0.335, pane);
  for (const s of [-1, 1]) {
    const x = s * 3.173;
    arch(d, x - 0.237, x + 0.237, 54, 51, -0.51, 0.432, steel);
    const skirt = s * 24.731;
    arch(d, skirt - 0.91, skirt + 0.91, 54, 51, -0.083, 0.314, orange);
    const edge = s * 20.731;
    arch(d, edge - 1.76, edge + 1.76, 54, 51, -0.091, 0.298, enamel);
    const rim = s * 26.35;
    arch(d, rim - 0.52, rim + 0.52, 54, 50.5, -0.63, 0.37, iron);
    const z = 54 + s * 26.317;
    arch(d, -26.71, 26.71, z, 1.461, -1.279, 0.497, coal);
    arch(d, -26.61, 26.61, z + s * 0.741, 0.478, -1.183, 0.64, ivory);
    arch(d, -26.29, 26.29, z + s * 0.977, 0.153, -0.811, -0.428, orange);
  }
  for (let j = 0; j < 18; j++) {
    const z = 29.71 + j * 2.847;
    arch(d, -3.17, 3.17, z, 0.11, -0.123, 0.418, iron);
  }
  return d.finish();
}
function crossbeam(d: Frame, z: number) {
  arch(d, -24.875, 24.875, z, 0.273, -1.532, -0.737, steel);
  arch(d, -24.954, 24.954, z, 0.542, -1.652, -1.41, iron);
  arch(d, -24.511, 24.511, z, 0.181, -3.231, -2.894, ivory);
  for (let j = -15; j < 15; j++) {
    const x = j * 1.598,
      next = x + 1.598;
    const sign = Math.abs(j) % 2;
    d.beam(
      [x, crown(x) - (sign ? 1.52 : 3.088), z],
      [next, crown(next) - (sign ? 3.088 : 1.52), z],
      sign ? 0.126 : 0.094,
      0.137,
      steel,
    );
  }
}
export function ribs() {
  const d = new Frame();
  for (let j = 0; j < 7; j++) {
    const z = 34.39 + j * 6.54;
    crossbeam(d, z);
    for (const s of [-1, 1]) {
      d.beam([s * 24.73, 0.177, z], [s * 22.49, 14.46, z], 0.873, 0.613, iron);
      d.beam([s * 21.572, 0.139, z], [s * 22.842, 15.459, z], 0.728, 0.491, steel);
      d.beam([s * 22.24, 5.753, z], [s * 23.574, 11.214, z], 0.267, 0.464, orange);
      d.block([s * 23.181, 1.053, z], [4.411, 2.353, 1.11], iron, 0.146);
      d.block([s * 22.347, 1.482, z], [3.117, 0.419, 1.259], orange);
    }
  }
  return d.finish();
}
