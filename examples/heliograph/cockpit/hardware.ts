import type { Color } from "@crystal/geometry";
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
    f.block([side * 0.363, 0, 0.047], [0.008, 0.129, 0.008], basalt);
    f.block([side * 0.363, 0.079, 0.047], [0.008, 0.016, 0.008], porcelain);
    f.block([side * 0.363, -0.079, 0.047], [0.008, 0.016, 0.008], honey);
  }
}

function clip(f: Frame, t: number, c: Color) {
  const [x, y] = polar(0.138, t);
  f.block([x, y, 0.059], [0.027, 0.041, 0.015], c, 0.003, [0, 0, t]);
  f.block([x, y, 0.066], [0.023, 0.018, 0.012], carbon, 0.002, [0, 0, t]);
  stud(f, x, y, 0.072, 0.007);
}

export function retainer(f: Frame, side: number) {
  f.hoop(0.134, 0.012, 0.053, 0.017, basalt, 64);
  f.hoop(0.106, 0.005, 0.065, 0.012, alloy, 64);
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
  lock.block([0, 0, 0.003], [0.018, 0.084, 0.008], gasket);
  for (const y of sides) stud(lock, 0, y * 0.062, 0.003, 0.008);
  f.add(lock.finish(), [side * 0.178, 0, 0.025]);
}

function vent() {
  const f = new Frame();
  housing(f, 0.106, 0.116, 0.156, 0.042, carbon, 0.015);
  rim(f, 0.1, 0.107, 0.013, 0.041, 0.022, 0.014, basalt);
  rim(f, 0.083, 0.087, 0.011, 0.032, 0.011, 0.015, alloy);
  rim(f, 0.079, 0.083, 0.014, 0.03, 0.015, 0.019, gasket);
  for (let i = -3; i <= 3; i++) {
    const w = 0.129 - Math.max(0, Math.abs(i) - 2) * 0.027;
    f.block([0, i * 0.018, 0.012], [w, 0.006, 0.029], basalt, 0, [-0.654, 0, 0]);
  }
  f.block([0, 0.006, 0.027], [0.066, 0.014, 0.019], carbon, 0.003);
  f.block([0, 0.008, 0.037], [0.048, 0.004, 0.005], porcelain);
  return f.finish();
}

export function outlets(f: Frame) {
  const mesh = vent();
  for (const side of sides) f.add(mesh, [side * 0.79, -0.48, -0.917], [-0.174, -side * 0.506, 0]);
}
