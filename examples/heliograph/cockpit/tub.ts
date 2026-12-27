import { type Color, surface, type Vec3 } from "@crystal/geometry";
import { type Frame, tau } from "../solar/frame.ts";
import { alloy, basalt, carbon, gasket, porcelain, sides } from "./case.ts";
import { platform } from "./platform.ts";

function wall(t: number, h: number, k: number): Vec3 {
  const a = Math.sin(t),
    b = Math.cos(t);
  const fit = (a ** 4 + b ** 4) ** -0.25;
  const x = a * fit,
    z = -b * fit;
  const line = -0.343 - 0.097 * Math.max(0, b) ** 2 + 0.068 * Math.max(0, -b);
  return [1.107 * k * x, line + h, 1.214 * k * z];
}
function moulding(f: Frame, height: number, offset: number, r: number, color: Color, setback = 0) {
  f.pipe(
    Array.from({ length: 97 }, (_, i) => {
      const t = (i / 96) * tau;
      return wall(t, height, offset + setback * Math.max(0, Math.cos(t)));
    }),
    r,
    color,
    8,
  );
}
export function tub(f: Frame) {
  const sections = [
    [-0.908, 0.02],
    [-0.898, 0.63],
    [-0.828, 0.728],
    [-0.706, 0.747],
    [-0.427, 0.758],
    [-0.306, 0.773],
    [-0.196, 0.846],
    [-0.136, 0.884],
    [-0.033, 0.924],
    [-0.012, 0.973],
    [0, 1],
    [-0.016, 1.039],
    [-0.163, 1.06],
  ];
  const last = sections.length - 1;
  f.add(
    surface(
      96,
      last,
      (u, v) => {
        const [h, k] = sections[Math.round(v * last)];
        return wall(u * tau, h, k);
      },
      (_, v) => (v > 0.72 ? [0.075, 0.097, 0.109, 0.2] : carbon),
    ),
  );
  platform(f);
  moulding(f, -0.012, 0.956, 0.022, gasket);
  moulding(f, -0.029, 0.922, 0.013, alloy);
  moulding(f, -0.083, 0.899, 0.012, gasket);
  moulding(f, -0.152, 0.872, 0.013, porcelain, 0.076);
  moulding(f, -0.303, 0.77, 0.022, gasket);
  for (const s of sides) {
    for (const t of [1.01, 1.29, 1.67, 2.23, 2.71]) {
      const high = wall(s * t, -0.047, 0.913);
      const mid = wall(s * t, -0.19, 0.834);
      const toe = wall(s * t, -0.613, 0.72);
      f.pipe([toe, mid, high], 0.041, basalt, 8);
    }
  }
}

export function aft(f: Frame) {
  const band = (z: number, h: number) =>
    Array.from({ length: 57 }, (_, i): Vec3 => {
      const t = (i - 28) * 0.062;
      const x = Math.sin(t);
      return [x * (0.966 + h), (0.957 + h) * Math.cos(t) - 0.117, z - 0.223 * x * x];
    });
  f.pipe(band(1.017, 0), 0.053, carbon, 12);
  f.pipe(band(0.96, 0.004), 0.031, basalt, 12);
  f.pipe(band(0.951, -0.03), 0.008, porcelain, 8);
  for (const s of sides) {
    const joint: Vec3 = [s * 0.482, 0.72, 0.969];
    f.pipe(
      [[s * 0.34, 0.669, -1.035], [s * 0.412, 0.787, -0.546], [s * 0.496, 0.824, 0.28], joint],
      0.029,
      basalt,
      10,
    );
    f.pipe(
      [
        [s * 0.353, 0.665, -1.021],
        [s * 0.435, 0.779, -0.554],
        [s * 0.514, 0.812, 0.28],
        [s * 0.502, 0.71, 0.971],
      ],
      0.012,
      gasket,
      8,
    );
    f.pipe(
      [
        [s * 0.998, -0.342, 0.735],
        [s * 0.956, -0.146, 0.771],
        [s * 0.945, 0.063, 0.755],
      ],
      0.068,
      carbon,
      12,
    );
  }
}
