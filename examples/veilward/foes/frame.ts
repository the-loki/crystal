import type { Vec3 } from "@crystal/geometry";
import {
  ash,
  basalt,
  bronze,
  curve,
  diamond,
  Forge,
  gold,
  heat,
  iron,
  ivory,
  plate,
  rock,
  rust,
  slate,
  tau,
} from "./alloy.ts";

function guardJoint(f: Forge, r: number, arm: boolean) {
  const g = new Forge();
  plate(
    g,
    [
      [0, -0.276],
      [r * 0.94, -0.089],
      [r * 1.092, 0.084],
      [r * 0.732, 0.219],
      [0, 0.301],
      [-r * 0.732, 0.219],
      [-r * 1.092, 0.084],
      [-r * 0.94, -0.089],
    ],
    r * 1.222,
    0.087,
    slate,
    bronze,
    0.19,
  );
  plate(
    g,
    [
      [0, -0.158],
      [r * 0.811, -0.043],
      [r * 0.68, 0.118],
      [0, 0.25],
      [-r * 0.68, 0.118],
      [-r * 0.811, -0.043],
    ],
    r * 1.35,
    0.052,
    arm ? rust : rock,
    gold,
    0.13,
  );
  diamond(g, [0, 0.034, r * 1.404], r * 0.455, 0.162, iron, bronze);
  diamond(g, [0, 0.034, r * 1.449], r * 0.154, 0.086, heat, rust);
  for (const s of [-1, 1]) {
    const x = s * r;
    g.wire(
      [
        [x * 0.894, -0.068, r * 1.24],
        [x * 0.914, 0.071, r * 1.24],
        [x * 0.681, 0.204, r * 1.24],
      ],
      r * 0.036,
      gold,
      6,
    );
  }
  const cover = g.finish();
  for (const angle of [0, Math.PI]) f.add(cover, [0, 0, 0], [0, angle, 0]);
}

function column(heavy: boolean, lower: boolean, arm: boolean) {
  const f = new Forge(),
    r = (heavy ? 0.116 : 0.077) * (arm ? 1 : 1.041);
  const a = lower ? 0.75 : 0.9,
    b = lower ? 0.95 : 0.81;
  f.shell(
    [
      [0, r * 0.59, r * 0.59],
      [0.086, r * a, r * a],
      [0.84, r * b, r * b],
      [1, r * 0.59, r * 0.59],
    ],
    iron,
    16,
  );
  for (const y of [0.08, 0.21, 0.68, 0.87]) {
    const w = r * (y > 0.5 ? b : a);
    f.edge([y, w, w], r * 0.12, y === 0.21 ? heat : bronze, 0, tau, 16);
  }
  for (let i = 0; i < 6; i++) {
    const t = (i * tau) / 6;
    const point = (y: number, w: number): Vec3 => [Math.sin(t) * r * w, y, Math.cos(t) * r * w];
    f.wire(
      [point(0.17, a), point(0.26, a * 1.08), point(0.61, b * 1.13), point(0.83, b)],
      r * 0.128,
      i % 2 ? bronze : basalt,
      6,
    );
  }
  for (const s of [-1, 1]) {
    const x = s * r;
    const jacket = [
      [0.25, r * 1.03, r * 1.03],
      [0.314, r * 1.21, r * 1.18],
      [0.711, r * 1.24, r * 1.13],
      [0.792, r * 1.03, r * 1.02],
    ] as const;
    if (s === 1) f.shell(jacket, heavy ? slate : rust, 10);
    f.leaf(
      [x * 0.82, 0.165, 0],
      [x * 1.11, 0.872, 0],
      [0, 0.018, r * 0.78],
      r * 0.31,
      heavy ? rock : iron,
      [x * 0.29, 0, 0],
    );
    if (heavy)
      f.trace(
        curve([x * 0.97, 0.219, 0], [x * 1.98, 0.47, 0], [x * 1.11, 0.82, 0]),
        r * 0.057,
        gold,
        11,
        6,
      );
  }
  for (const axis of [-1, 1]) {
    const behind = axis === -1;
    const g = new Forge();
    plate(
      g,
      [
        [-r * 0.79, 0.724],
        [-r, 0.383],
        [0, 0.19],
        [r, 0.383],
        [r * 0.78, 0.72],
        [0, 0.878],
      ],
      r * 1.32,
      r * 0.54,
      behind ? rock : iron,
      bronze,
    );
    if (heavy) {
      plate(
        g,
        [
          [0, 0.298],
          [r * 0.5, 0.393],
          [r * 0.43, 0.665],
          [0, 0.794],
          [-r * 0.43, 0.665],
          [-r * 0.5, 0.393],
        ],
        r * 1.44,
        r * 0.17,
        behind ? slate : rust,
        gold,
      );
      g.wire(
        [
          [0, 0.361, r * 1.46],
          [0, 0.688, r * 1.46],
        ],
        r * 0.047,
        heat,
        6,
      );
    }
    f.add(g.finish(), [0, 0, 0], [0, axis === -1 ? Math.PI : 0, 0]);
  }
  f.ell([0, 0.04, 0], [r * 1.1, 0.219, r * 1.14], basalt, undefined, 14);
  if (lower) guardJoint(f, r, arm);
  for (const s of [-1, 1]) {
    f.halo([s * r * 0.978, 0.04, 0], r * 0.65, r * 0.13, bronze, [0, 0, Math.PI / 2], 15);
    f.ell([s * r * 1.08, 0.04, 0], [r * 0.147, r * 0.66, r * 0.58], slate, undefined, 10);
  }
  return f.finish();
}
function foot(heavy: boolean) {
  const f = new Forge(),
    r = heavy ? 0.151 : 0.103;
  f.shell(
    [
      [-0.111, r * 0.39, 0.059, 0.038],
      [-0.11, r, 0.168, 0.038],
      [-0.081, r, 0.187, 0.04],
      [-0.048, r * 0.92, 0.179, 0.044],
      [0.026, r * 0.83, 0.151, 0.028],
      [0.069, r * 0.64, 0.094],
    ],
    basalt,
    13,
  );
  f.edge([-0.073, r * 0.968, 0.181, 0.043], 0.007, bronze, 0, tau, 15);
  for (let i = -1; i <= 1; i++) {
    const x = r * i * 0.613;
    f.leaf(
      [x, 0.042, 0.041],
      [x, -0.086, 0.261 - Math.abs(i) * 0.029],
      [r * 0.357, 0, 0],
      0.056,
      i === 0 ? rock : slate,
      [0, 0.01, 0],
    );
    f.wire(
      [
        [x, 0.051, 0.086],
        [x, 0.012, 0.168],
        [x, -0.043, 0.218 - Math.abs(i) * 0.026],
      ],
      0.008,
      bronze,
    );
    if (heavy)
      f.leaf(
        [x, 0.026, 0.111],
        [x, -0.094, 0.312 - Math.abs(i) * 0.029],
        [r * 0.29, 0, 0],
        0.038,
        gold,
        [0, 0.019, 0],
      );
  }
  return f.finish();
}
function hip(heavy: boolean) {
  const f = new Forge();
  f.shell(
    [
      [-0.129, 0.14, 0.084],
      [-0.093, 0.196, 0.139],
      [0.016, 0.214, 0.174],
      [0.12, 0.171, 0.138],
    ],
    basalt,
    22,
  );
  for (let i = 0; i < 7; i++)
    f.edge(
      [-0.028 + i * 0.023, 0.203 - i * 0.004, 0.165 - i * 0.003],
      0.016,
      i % 2 ? ash : iron,
      0,
      tau,
      22,
    );
  for (let j = 0; j < 12; j++) {
    const t = (j * tau) / 12;
    const p: Vec3 = [Math.sin(t) * 0.191, 0.053, Math.cos(t) * 0.151];
    f.ell(p, [0.052, 0.073, 0.038], slate, [0, t, 0], 10);
    f.rivet([p[0] * 1.185, 0.071, p[2] * 1.21], 0.019, bronze);
  }
  for (const s of [1, -1]) {
    for (let i = 0; i < 3; i++) {
      const x = s * (0.147 + i * 0.027),
        y = -0.224 + i * 0.063;
      f.leaf(
        [s * 0.162, 0.041 + i * 0.024, 0],
        [x, y, 0],
        [0, 0, 0.153],
        0.043,
        i % 2 ? rust : rock,
        [s * 0.068, 0, 0],
      );
      f.trace(
        curve([s * 0.2, y + 0.091, 0.123], [x * 1.5, y - 0.008, 0], [s * 0.209, y + 0.091, -0.11]),
        0.006,
        bronze,
        9,
      );
    }
  }
  for (const z of [1, -1]) {
    const g = new Forge();
    plate(
      g,
      [
        [-0.097, 0.042],
        [0.097, 0.042],
        [0.069, -0.241],
        [0, -0.35],
        [-0.068, -0.239],
      ],
      0.18,
      0.034,
      ash,
      bronze,
    );
    plate(
      g,
      [
        [0, 0.137],
        [0.105, 0.043],
        [0, -0.077],
        [-0.106, 0.043],
      ],
      0.224,
      0.058,
      heavy ? ivory : iron,
      bronze,
    );
    plate(
      g,
      [
        [0, 0.107],
        [0.052, 0.032],
        [0, -0.034],
        [-0.052, 0.032],
      ],
      0.237,
      0.021,
      heavy ? rust : heat,
      gold,
    );
    g.wire(
      [
        [-0.059, -0.132, 0.185],
        [0, -0.208, 0.185],
        [0.059, -0.132, 0.185],
      ],
      0.0055,
      gold,
    );
    f.add(g.finish(), [0, 0, 0], [0, z > 0 ? 0 : Math.PI, 0]);
  }
  return f.finish();
}
export function frame(heavy: boolean) {
  return {
    hip: hip(heavy),
    thigh: column(heavy, false, false),
    shin: column(heavy, true, false),
    boot: foot(heavy),
    upper: column(heavy, false, true),
    fore: column(heavy, true, true),
  };
}
