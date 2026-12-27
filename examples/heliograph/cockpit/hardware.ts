import { type Color, lathe, surface } from "@crystal/geometry";
import { axial, Frame, polar, tau } from "../solar/frame.ts";
import {
  alloy,
  basalt,
  carbon,
  gasket,
  honey,
  housing,
  lacquer,
  porcelain,
  rim,
  sides,
} from "./case.ts";

export function stud(f: Frame, x: number, y: number, z: number, r: number) {
  f.drum([x, y, z], r, 0.007, gasket, r * 0.98, 12, axial);
  f.drum([x, y, z + 0.0045], r * 0.81, 0.004, alloy, r * 0.68, 10, axial);
  f.drum([x, y, z + 0.007], r * 0.37, 0.002, gasket, r * 0.37, 6, axial);
}

export function edging(f: Frame) {
  rim(f, 0.384, 0.153, 0.018, 0.037, 0.012, 0.012, alloy);
  rim(f, 0.371, 0.142, 0.037, 0.032, 0.017, 0.013, carbon);
  rim(f, 0.355, 0.122, 0.048, 0.015, 0.009, 0.009, gasket);
  for (const side of sides) {
    for (const v of sides) stud(f, 0.353 * side, 0.119 * v, 0.041, 0.0093);
    f.block([side * 0.363, 0, 0.039], [0.016, 0.188, 0.016], basalt, 0.003);
    for (let j = -2; j <= 2; j++) {
      f.block(
        [side * 0.363, 0.023 * j, 0.048],
        [0.008, 0.013, 0.005],
        j === 0 ? alloy : gasket,
        0.001,
      );
    }
    f.block([side * 0.363, 0.079, 0.048], [0.008, 0.016, 0.008], porcelain);
    f.block([side * 0.363, -0.079, 0.048], [0.008, 0.016, 0.008], honey);
  }
}

function clip(f: Frame, t: number, c: Color) {
  const [x, y] = polar(0.143, t);
  f.block([x, y, 0.059], [0.027, 0.041, 0.015], c, 0.003, [0, 0, t]);
  f.block([x, y, 0.068], [0.019, 0.018, 0.011], carbon, 0.002, [0, 0, t]);
  stud(f, x, y, 0.072, 0.007);
}

function bezel(side: number) {
  const patina: Color = side < 0 ? [0.437, 0.214, 0.069, 0.8] : [0.082, 0.225, 0.278, 0.8];
  return lathe(
    [
      [0.106, 0.054],
      [0.112, 0.065],
      [0.112, 0.072],
      [0.11, 0.075],
      [0.106, 0.075],
      [0.103, 0.072],
      [0.102, 0.067],
      [0.102, 0.055],
    ],
    96,
    (_, v) => {
      if (v < 0.18 || v > 0.815) return basalt;
      if (v > 0.39 && v < 0.65) return patina;
      return alloy;
    },
  );
}

export function retainer(f: Frame, side: number) {
  f.hoop(0.134, 0.012, 0.053, 0.017, basalt, 64);
  f.add(bezel(side), [0, 0, 0], axial);
  f.hoop(0.095, 0.005, 0.066, 0.009, gasket, 64);
  for (const quadrant of sides) {
    clip(f, quadrant * 0.71, basalt);
    clip(f, Math.PI + quadrant * 0.71, basalt);
  }
  for (let i = 0; i < 24; i++) {
    const t = (i * tau) / 24;
    if (Math.abs(Math.cos(2 * t)) < 0.38) continue;
    f.block(polar(0.139, t, 0.062), [0.012, 0.004, 0.006], i === 6 ? lacquer : carbon, 0, [
      0,
      0,
      t,
    ]);
  }
  const lock = new Frame();
  housing(lock, 0.018, 0.087, 0.04, 0.016, basalt);
  lock.block([0, 0, 0.003], [0.018, 0.084, 0.01], gasket);
  for (const y of sides) stud(lock, 0, y * 0.062, 0.001, 0.008);
  f.add(lock.finish(), [side * 0.178, 0, 0.025]);
}

// Rolled louvres curve back into the outlet at either end.
function louvre(row: number) {
  const half = 0.069 - 0.012 * Math.max(0, Math.abs(row) - 2);
  const profile = [
    [-0.006, -0.005],
    [-0.007, 0.016],
    [-0.006, 0.025],
    [-0.003, 0.029],
    [0.001, 0.029],
    [0.006, 0.02],
    [0.009, 0.003],
  ];
  return surface(
    10,
    6,
    (u, v) => {
      const x = 2 * u - 1;
      const [y, z] = profile[Math.round(v * 6)];
      return [half * x, row * 0.018 + y + 0.003 * x * x, z - 0.007 * x ** 6];
    },
    (_, v) => {
      if (v < 0.2 || v > 0.88) return [0.009, 0.012, 0.016, 0.8];
      if (v === 0.5) return [0.119, 0.136, 0.145, 0.8];
      return basalt;
    },
  );
}

function vent() {
  const f = new Frame();
  housing(f, 0.106, 0.116, 0.156, 0.042, carbon, 0.015);
  rim(f, 0.1, 0.107, 0.013, 0.041, 0.022, 0.014, basalt);
  rim(f, 0.083, 0.087, 0.011, 0.032, 0.011, 0.015, alloy);
  rim(f, 0.079, 0.083, 0.014, 0.03, 0.015, 0.019, gasket);
  for (let i = -3; i <= 3; i++) f.add(louvre(i));
  f.block([0, 0, 0.032], [0.064, 0.024, 0.018], basalt, 0.005);
  f.block([0, 0, 0.041], [0.048, 0.017, 0.008], gasket, 0.003);
  f.block([0, 0.003, 0.045], [0.035, 0.004, 0.005], porcelain);
  for (const side of sides) {
    f.block([side * 0.0305, 0, 0.038], [0.008, 0.018, 0.01], lacquer, 0.002);
    stud(f, side * 0.073, 0.071, 0.013, 0.005);
  }
  return f.finish();
}

export function outlets(f: Frame) {
  const mesh = vent();
  for (const side of sides) f.add(mesh, [side * 0.79, -0.48, -0.917], [-0.174, -side * 0.506, 0]);
}
