import type { Vec3 } from "@crystal/geometry";
import {
  barbs,
  basalt,
  bronze,
  curve,
  diamond,
  engine,
  Forge,
  gold,
  heat,
  iron,
  ivory,
  lip,
  plate,
  rock,
  rust,
  slate,
  spark,
  tau,
} from "./alloy.ts";

export function sunWheel() {
  const f = new Forge();
  for (const [r, d, w, color] of [
    [0.696, 0.018, 0.009, heat],
    [0.72, -0.003, 0.024, iron],
    [0.774, 0, 0.018, bronze],
    [0.83, 0, 0.034, basalt],
    [0.838, 0.029, 0.006, gold],
    [0.886, 0.025, 0.009, bronze],
    [0.92, -0.012, 0.003, heat],
  ] as const) {
    f.halo([0, 0, d], r, w, color, undefined, 112);
  }
  const slab = new Forge();
  plate(
    slab,
    [
      [-0.106, 0.715],
      [-0.079, 0.853],
      [0, 0.911],
      [0.077, 0.853],
      [0.103, 0.715],
    ],
    0.044,
    0.081,
    slate,
    bronze,
    0.14,
  );
  diamond(slab, [0, 0.802, 0.052], 0.047, 0.083, gold, basalt);
  diamond(slab, [0, 0.804, 0.061], 0.022, 0.057, heat, rust);
  for (const s of [-1, 1]) {
    slab.wire(
      [
        [s * 0.052, 0.718, 0.048],
        [s * 0.078, 0.763, 0.048],
        [s * 0.066, 0.832, 0.047],
      ],
      0.0047,
      lip,
      5,
    );
  }
  const tile = slab.finish();
  for (let j = 0; j < 22; j++) {
    const t = (tau * j) / 22;
    f.add(tile, [0, 0, 0], [0, 0, t]);
    const point = (radius: number, z: number): Vec3 => [
      Math.sin(t) * radius,
      Math.cos(t) * radius,
      z,
    ];
    f.wire([point(0.682, 0.012), point(0.612, 0.01)], (r) => 0.018 * (1 - r) + 0.003, bronze, 7);
    f.rivet(point(0.665, 0.018), 0.011, spark);
  }
  return f.finish();
}

export function wingBlade() {
  const f = new Forge();
  for (const d of [-1, 1]) {
    const g = new Forge();
    plate(
      g,
      [
        [0, -0.093],
        [0.16, 0.16],
        [0.101, 0.436],
        [0, 0.842],
        [-0.096, 0.466],
        [-0.136, 0.071],
      ],
      0,
      0.044,
      basalt,
      bronze,
      0.12,
    );
    plate(
      g,
      [
        [0, -0.034],
        [0.116, 0.153],
        [0.082, 0.418],
        [0, 0.746],
        [-0.076, 0.414],
        [-0.097, 0.132],
      ],
      0.014,
      0.017,
      rock,
      gold,
      0.12,
    );
    plate(
      g,
      [
        [0, 0.148],
        [0.065, 0.294],
        [0, 0.702],
        [-0.064, 0.357],
      ],
      0.024,
      0.014,
      iron,
      bronze,
      0.12,
    );
    diamond(g, [0, 0.383, 0.03], 0.023, 0.21, heat, rust);
    for (const s of [1, -1]) {
      g.wire(
        [
          [s * 0.087, 0.109, 0.022],
          [s * 0.069, 0.35, 0.023],
          [s * 0.017, 0.647, 0.022],
        ],
        0.0047,
        gold,
      );
      g.wire(
        [
          [s * 0.114, 0.101, 0.017],
          [s * 0.092, 0.369, 0.015],
        ],
        0.0037,
        heat,
      );
      for (let i = 0; i < 4; i++) {
        const x = s * (0.117 - i * 0.009),
          y = 0.177 + i * 0.044;
        g.wire(
          [
            [x, y, 0.021],
            [x * 0.695, y + 0.042, 0.021],
          ],
          0.0037,
          bronze,
          5,
        );
      }
    }
    g.halo([0, 0.103, 0.033], 0.078, 0.011, bronze, undefined, 18);
    g.halo([0, 0.103, 0.034], 0.056, 0.0049, gold, undefined, 16);
    g.ell([0, 0.103, 0.038], [0.046, 0.046, 0.025], heat, undefined, 12);
    f.add(g.finish(), [0, 0, d * 0.009], [0, d > 0 ? 0 : Math.PI, 0]);
  }
  return f.finish();
}

export function shoulder() {
  const f = new Forge();
  f.ell([0, 0, 0], [0.196, 0.187, 0.243], basalt, undefined, 20);
  for (let i = 0; i < 4; i++) {
    const x = 0.116 - 0.024 * i,
      y = -0.214 + i * 0.074;
    f.shell(
      [
        [y, 0.14, 0.197, 0, 0.032, x],
        [y + 0.02, 0.168, 0.209, 0, 0.033, x],
        [y + 0.051, 0.162, 0.203, 0, 0.026, x],
        [y + 0.121, 0.112, 0.167, 0, 0.016, x],
      ],
      i % 2 ? iron : rock,
      16,
    );
    f.edge([y + 0.023, 0.167, 0.209, 0, 0.035, x], 0.0086, bronze, 0, tau, 24);
    f.edge([y + 0.039, 0.164, 0.205, 0, 0.031, x], 0.0032, i === 1 ? heat : gold, 0, tau, 24);
  }
  for (let j = 0; j < 3; j++) {
    const z = j * 0.112 - 0.11;
    barbs(
      f,
      [0.044, 0.014, z],
      [0.262, 0.143, z],
      [0.334 - j * 0.044, 0.32 - j * 0.034, z - 0.098],
      0.066,
    );
  }
  for (const s of [-1, 1]) {
    const g = new Forge();
    plate(
      g,
      [
        [-0.169, 0.076],
        [-0.089, 0.166],
        [0.177, 0.198],
        [0.289, 0.091],
        [0.264, -0.061],
        [0.064, -0.181],
        [-0.097, -0.068],
      ],
      0.232,
      0.165,
      rock,
      bronze,
      0.16,
    );
    plate(
      g,
      [
        [-0.089, 0.081],
        [0.129, 0.146],
        [0.236, 0.071],
        [0.218, -0.061],
        [0.091, -0.149],
      ],
      0.248,
      0.102,
      ivory,
      iron,
      0.115,
    );
    engine(g, 0.097, 0.008, 0.256, 0.097, 8);
    for (let j = 0; j < 6; j++)
      g.rivet([0.005 + j * 0.031, 0.116 - j * 0.003, 0.261], 0.009, bronze);
    f.add(g.finish(), [0, 0, 0], [0, 0, 0], [1, 1, s]);
  }
  const cap = new Forge();
  engine(cap, 0, 0, 0, 0.139, 12);
  f.add(cap.finish(), [0.267, 0.01, 0], [0, Math.PI / 2, 0]);
  return f.finish();
}

export function warAxe() {
  const f = new Forge();
  f.wire(
    [
      [0, -0.438, 0],
      [0, 0.91, 0],
    ],
    0.057,
    basalt,
    14,
  );
  for (let i = 0; i < 13; i++) {
    const y = -0.387 + i * 0.079;
    f.edge([y, 0.063, 0.063], 0.009, i % 2 ? bronze : rust, 0, tau, 16);
    f.edge([y + 0.024, 0.057, 0.057], 0.006, i === 8 ? heat : iron, 0, tau, 14);
  }
  f.ell([0, -0.447, 0], [0.09, 0.115, 0.09], bronze);
  f.halo([0, -0.436, 0], 0.088, 0.014, iron, [0, 0, 0], 24);
  f.ell([0, -0.503, 0], [0.067, 0.071, 0.067], heat);
  for (const d of [-1, 1]) {
    const g = new Forge();
    for (const s of [1, -1]) {
      const edge = new Forge();
      plate(
        edge,
        [
          [0.019, 0.489],
          [0.148, 0.518],
          [0.31, 0.336],
          [0.355, 0.574],
          [0.28, 0.801],
          [0.092, 0.948],
          [0.008, 0.766],
        ],
        0.062,
        0.129,
        slate,
        gold,
        0.13,
      );
      plate(
        edge,
        [
          [0.041, 0.547],
          [0.169, 0.591],
          [0.299, 0.438],
          [0.282, 0.647],
          [0.209, 0.804],
          [0.072, 0.882],
        ],
        0.076,
        0.022,
        rock,
        bronze,
        0.103,
      );
      plate(
        edge,
        [
          [0.092, 0.609],
          [0.183, 0.625],
          [0.264, 0.566],
          [0.141, 0.79],
          [0.081, 0.837],
        ],
        0.084,
        0.011,
        basalt,
        bronze,
      );
      edge.wire(
        [
          [0.111, 0.624, 0.09],
          [0.189, 0.664, 0.09],
          [0.092, 0.814, 0.09],
        ],
        0.008,
        heat,
      );
      edge.wire(
        [
          [0.31, 0.358, 0.064],
          [0.331, 0.582, 0.065],
          [0.264, 0.782, 0.066],
          [0.124, 0.906, 0.064],
        ],
        0.009,
        spark,
      );
      for (let i = 0; i < 5; i++)
        edge.rivet([0.092 + i * 0.026, 0.566 + 0.008 * i, 0.082], 0.008, gold);
      g.add(edge.finish(), [0, 0, 0], [0, 0, 0], [s, 1, 1]);
    }
    diamond(g, [0, 0.698, 0.093], 0.177, 0.274, iron, gold);
    engine(g, 0, 0.679, 0.115, 0.111, 12);
    f.add(g.finish(), [0, 0, 0], [0, d < 0 ? Math.PI : 0, 0]);
  }
  f.ell([0, 0, 0], [0.139, 0.14, 0.127], iron);
  for (let j = 0; j < 4; j++) {
    const y = 0.075 - 0.052 * j;
    f.trace(
      curve([0.097, y, -0.061], [0.187, y, 0.171], [-0.075, y, 0.106]),
      0.028,
      j % 2 ? bronze : rock,
      11,
    );
  }
  return f.finish();
}

export function claw() {
  const f = new Forge();
  f.ell([0, 0, 0], [0.141, 0.131, 0.126], iron);
  engine(f, 0, 0.055, 0.094, 0.139, 10);
  for (let i = 0; i < 5; i++) {
    const a = (tau * i) / 5;
    const digit = new Forge();
    digit.wire(
      [
        [0, 0.096, -0.018],
        [0, 0.171, 0.049],
        [0, 0.181, 0.163],
      ],
      0.044,
      iron,
      9,
    );
    digit.ell([0, 0.169, 0.051], [0.061, 0.055, 0.058], bronze);
    digit.halo([0, 0.169, 0.051], 0.052, 0.008, basalt, [0, 0, Math.PI / 2], 18);
    barbs(digit, [0, 0.181, 0.093], [0, 0.208, 0.258], [0, 0.069, 0.331], 0.044);
    digit.trace(curve([0, 0.196, 0.14], [0, 0.214, 0.267], [0, 0.085, 0.31]), 0.0048, heat, 12);
    f.add(digit.finish(), [0, 0, 0], [0, 0, a]);
  }
  return f.finish();
}
