import { surface, type Vec3 } from "@crystal/geometry";
import {
  black,
  brass,
  bronze,
  curve,
  Forge,
  glow,
  gold,
  hide,
  jade,
  pale,
  red,
  steel,
  tau,
} from "./forge.ts";
import { bladeTip } from "./pose.ts";

function blade(f: Forge) {
  const center = (v: number) => 0.059 * v ** 2;
  const width = (v: number) => 0.046 * (1 - v * 0.41) * Math.max(0, Math.min(1, (1 - v) * 7));
  const height = (v: number) => 0.144 + v * (bladeTip[1] - 0.144);
  const panels = [
    [-1, 0.04],
    [-0.86, 0.38],
    [-0.36, 0.73],
    [-0.25, 1],
    [-0.17, 0.65],
    [0, 0.62],
    [0.17, 0.65],
    [0.25, 1],
    [0.36, 0.73],
    [0.86, 0.38],
    [1, 0.04],
  ] as const;
  const colors = [steel, bronze, gold, black, glow, glow, black, gold, bronze, steel];
  for (const side of [1, -1]) {
    for (let i = 0; i < panels.length - 1; i++) {
      const a = panels[i],
        b = panels[i + 1];
      f.add(
        surface(
          2,
          36,
          (u, v) => {
            const t = side === 1 ? u : 1 - u;
            const z = (a[1] + (b[1] - a[1]) * t) * 0.013;
            return [
              center(v) + width(v) * (a[0] + (b[0] - a[0]) * t),
              height(v),
              z * side * Math.min((1 - v) * 6, 1),
            ];
          },
          colors[i],
        ),
      );
    }
    for (let i = 0; i < 6; i++) {
      const t = 0.07 + i * 0.12,
        y = height(t);
      f.leaf(
        [center(t), y, side * 0.01],
        [center(t + 0.038), y + 0.037, side * 0.011],
        [0.0063, 0, 0],
        0.0026,
        pale,
      );
    }
    for (const d of [-1, 1]) {
      const a: Vec3 = [d * 0.018, 0.156, 0.009 * side],
        b: Vec3 = [d * 0.037, 0.4, 0.006 * side];
      f.leaf(a, b, [0.017, 0, 0], 0.009, jade, [d * 0.013, 0, 0]);
      f.trace(
        curve([d * 0.016, 0.151, 0.012 * side], [d * 0.049, 0.24, 0.026 * side], b),
        (t) => 0.005 * (1 - t) + 0.0008,
        gold,
      );
    }
  }
}
export function sword() {
  const f = new Forge();
  blade(f);
  f.shell(
    [
      [-0.24, 0.004, 0.006],
      [-0.224, 0.031, 0.031],
      [-0.168, 0.021, 0.021],
      [0.103, 0.021, 0.021],
      [0.115, 0.039, 0.031],
    ],
    hide,
    18,
  );
  for (let i = 0; i < 13; i++) {
    const y = i * 0.021 - 0.16;
    const p =
      (s: number) =>
      (t: number): Vec3 => [
        0.02 * Math.cos(tau * t),
        y + s * 0.009 * Math.sin(tau * t),
        0.02 * Math.sin(tau * t),
      ];
    f.trace(p(1), 0.0034, i % 3 === 0 ? gold : black, 18, 6);
    f.trace(p(-1), 0.0034, brass, 18, 6);
  }
  for (const y of [-0.218, -0.182, 0.093, 0.123])
    f.edge([y, 0.026, 0.026], 0.006, gold, 0, tau, 22);
  f.ell([0, -0.229, 0], [0.038, 0.048, 0.038], bronze);
  f.halo([0, -0.227, 0], 0.036, 0.006, gold);
  f.rivet([0, -0.232, 0.034], 0.012, glow);
  f.rivet([0, -0.232, -0.034], 0.012, glow);
  f.ell([0, 0.139, 0], [0.088, 0.052, 0.032], brass);
  for (const s of [1, -1]) {
    f.leaf([0.024 * s, 0.133, 0], [0.191 * s, 0.211, 0], [0, 0.034, 0], 0.019, bronze, [
      0.007 * s,
      -0.023,
      0,
    ]);
    f.leaf([0.019 * s, 0.116, 0], [0.146 * s, 0.045, 0], [0, 0.021, 0], 0.014, gold, [
      0.008 * s,
      0.01,
      0,
    ]);
    f.leaf(
      [0.035 * s, 0.14, 0],
      [0.109 * s, 0.245, 0],
      [0.018 * s, -0.008, 0],
      0.013,
      jade,
      [0, -0.009, 0],
    );
    for (const d of [1, -1]) {
      f.trace(
        curve([0.036 * s, 0.146, d * 0.016], [0.117 * s, 0.182, 0.027 * d], [0.191 * s, 0.212, 0]),
        (t) => 0.006 * (1 - t) + 0.0015,
        gold,
      );
      f.trace(
        curve([0.051 * s, 0.119, d * 0.014], [0.13 * s, 0.11, 0.028 * d], [0.19 * s, 0.21, 0]),
        (t) => 0.005 * (1 - t) + 0.0008,
        pale,
      );
      f.rivet([0.084 * s, 0.152, d * 0.02], 0.007, glow);
    }
    f.halo([0, 0.145, s * 0.026], 0.044, 0.008, gold);
    f.ell([0, 0.145, s * 0.029], [0.035, 0.034, 0.012], black);
    f.leaf([0, 0.102, 0.044 * s], [0, 0.193, 0.044 * s], [0.018, 0, 0], 0.0065, glow);
  }
  f.trace(curve([0, -0.253, 0], [-0.023, -0.286, 0.008], [0.028, -0.336, 0.047]), 0.0046, red);
  return f.finish();
}
