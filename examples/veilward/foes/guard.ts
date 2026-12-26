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
  plate,
  rock,
  rust,
  slate,
  spark,
  tau,
} from "./alloy.ts";
import { frame } from "./frame.ts";
import { feather } from "./insignia.ts";

function shield() {
  const f = new Forge();
  const shape = (r: number) =>
    [
      [-0.312 * r, 0.333 * r],
      [0, 0.481 * r],
      [0.312 * r, 0.333 * r],
      [0.29 * r, -0.274 * r],
      [0, -0.647 * r],
      [-0.29 * r, -0.274 * r],
    ] as const;
  plate(f, shape(1), 0.149, 0.113, iron, gold, 0.087);
  plate(f, shape(0.88), 0.158, 0.025, rock, basalt);
  plate(f, shape(0.69), 0.175, 0.034, slate, bronze);
  for (const s of [-1, 1]) {
    plate(
      f,
      [
        [0.164 * s, 0.301],
        [0.232 * s, 0.13],
        [0.186 * s, -0.217],
        [0.053 * s, -0.389],
        [0.109 * s, -0.129],
        [0.081 * s, 0.04],
      ],
      0.194,
      0.04,
      ivory,
      bronze,
    );
    f.wire(
      [
        [s * 0.222, 0.231, 0.181],
        [s * 0.264, 0.177, 0.166],
        [s * 0.251, -0.223, 0.179],
        [s * 0.084, -0.427, 0.181],
      ],
      0.008,
      heat,
    );
    for (let i = 0; i < 7; i++) {
      f.rivet([s * (0.285 - i * 0.0024), 0.282 - i * 0.079, 0.147], 0.011, gold);
    }
    barbs(f, [s * 0.236, 0.258, 0.068], [s * 0.302, 0.405, 0.097], [s * 0.29, 0.532, 0.134], 0.048);
  }
  diamond(f, [0, 0.013, 0.192], 0.119, 0.392, basalt, gold);
  engine(f, 0, 0.041, 0.216, 0.139, 8);
  diamond(f, [0, -0.207, 0.22], 0.034, 0.111, heat);
  f.ell([0, 0, 0], [0.083, 0.082, 0.071], rust);
  return f.finish();
}

function glaive() {
  const f = new Forge();
  f.wire(
    [
      [0, -0.41, 0],
      [0, 0.976, 0],
    ],
    0.033,
    iron,
    12,
  );
  for (let i = 0; i < 12; i++)
    f.edge([-0.343 + i * 0.114, 0.035, 0.035], 0.0053, i % 2 ? bronze : gold, 0, tau, 14);
  f.ell([0, 0, 0], [0.085, 0.109, 0.083], slate);
  f.ell([0, -0.416, 0], [0.053, 0.071, 0.053], bronze);
  for (const side of [-1, 1]) {
    const edge = new Forge();
    plate(
      edge,
      [
        [0, 0.696],
        [0.153, 0.92],
        [0.126, 1.182],
        [0, 1.38],
        [-0.085, 1.222],
        [-0.036, 0.93],
      ],
      0.031,
      0.066,
      ivory,
      bronze,
    );
    plate(
      edge,
      [
        [0, 0.837],
        [0.109, 0.95],
        [0.07, 1.196],
        [0, 1.31],
        [-0.033, 1.17],
      ],
      0.036,
      0.016,
      iron,
      bronze,
    );
    diamond(edge, [0.013, 1.09, 0.047], 0.026, 0.206, heat);
    edge.wire(
      [
        [0.034, 0.805, 0.046],
        [0.133, 0.953, 0.046],
        [0.087, 1.188, 0.048],
      ],
      0.005,
      spark,
    );
    f.add(edge.finish(), [0, 0, 0], [0, side < 0 ? Math.PI : 0, 0]);
  }
  return f.finish();
}

function head() {
  const f = new Forge();
  f.shell(
    [
      [0.031, 0.079, 0.071],
      [0.134, 0.127, 0.13],
      [0.284, 0.149, 0.129],
      [0.371, 0.117, 0.111],
      [0.433, 0.05, 0.051],
    ],
    basalt,
    14,
  );
  plate(
    f,
    [
      [0, 0.399],
      [0.158, 0.314],
      [0.094, 0.081],
      [0, 0.022],
      [-0.101, 0.081],
      [-0.158, 0.314],
    ],
    0.164,
    0.114,
    rock,
    bronze,
  );
  plate(
    f,
    [
      [0, 0.305],
      [0.146, 0.272],
      [0.127, 0.196],
      [0, 0.143],
      [-0.127, 0.196],
      [-0.146, 0.272],
    ],
    0.176,
    0.03,
    basalt,
  );
  for (const s of [-1, 1]) {
    f.wire(
      [
        [s * 0.008, 0.182, 0.182],
        [s * 0.11, 0.248, 0.185],
      ],
      0.011,
      heat,
    );
    f.wire(
      [
        [s * 0.046, 0.138, 0.169],
        [s * 0.063, 0.079, 0.17],
      ],
      0.008,
      iron,
    );
    barbs(f, [s * 0.107, 0.26, 0], [s * 0.21, 0.357, -0.008], [s * 0.204, 0.531, -0.096], 0.057);
  }
  diamond(f, [0, 0.312, 0.19], 0.027, 0.158, gold, bronze);
  diamond(f, [0, 0.343, 0.203], 0.016, 0.059, heat);
  return f.finish();
}

function cuirass() {
  const f = new Forge();
  f.shell(
    [
      [0.056, 0.162, 0.109],
      [0.157, 0.203, 0.16],
      [0.367, 0.294, 0.224],
      [0.487, 0.298, 0.192],
      [0.569, 0.198, 0.139],
      [0.612, 0.113, 0.085],
    ],
    iron,
    20,
  );
  for (let i = 0; i < 4; i++) {
    f.edge(
      [0.211 + i * 0.049, 0.246 + i * 0.018, 0.179 + i * 0.014, 0, 0.073],
      0.018,
      i % 2 ? rust : bronze,
      0,
      tau,
      22,
    );
  }
  for (const side of [-1, 1]) {
    const g = new Forge();
    for (const s of [-1, 1]) {
      plate(
        g,
        [
          [0.021 * s, 0.535],
          [s * 0.27, 0.545],
          [s * 0.251, 0.377],
          [s * 0.101, 0.251],
          [s * 0.038, 0.295],
        ],
        0.205,
        0.11,
        rock,
        bronze,
      );
      g.trace(
        curve([s * 0.061, 0.302, 0.218], [s * 0.206, 0.411, 0.214], [s * 0.228, 0.504, 0.218]),
        0.008,
        gold,
      );
    }
    engine(g, 0, 0.394, 0.226, 0.103, 8);
    f.add(g.finish(), [0, 0, 0], [0, side === 1 ? 0 : Math.PI, 0]);
  }
  f.shell(
    [
      [0.531, 0.211, 0.169],
      [0.583, 0.194, 0.17],
      [0.638, 0.161, 0.155],
    ],
    rust,
    16,
  );
  f.edge([0.617, 0.177, 0.164], 0.013, bronze);
  return f.finish();
}

function pad() {
  const f = new Forge();
  f.ell([0, 0, 0], [0.16, 0.121, 0.159], slate);
  for (let i = 0; i < 3; i++) {
    const y = -0.085 + 0.059 * i,
      x = 0.111 - i * 0.035;
    f.shell(
      [
        [y, 0.106, 0.151, 0, 0.021, x],
        [y + 0.027, 0.138, 0.177, 0, 0.018, x],
        [y + 0.109, 0.089, 0.11, 0, 0, x - 0.036],
      ],
      i % 2 ? iron : rock,
      12,
    );
    f.edge([y + 0.012, 0.13, 0.168, 0, 0.021, x], 0.008, bronze, 0, tau, 14);
  }
  f.wire(
    [
      [0.143, 0.087, 0.068],
      [0.087, 0.186, -0.018],
      [0.171, 0.257, -0.081],
    ],
    (t) => 0.044 * (1 - t) + 0.001,
    iron,
  );
  return f.finish();
}

export function guardModel() {
  return {
    ...frame(false),
    head: head(),
    pads: pad(),
    chest: cuirass(),
    blade: glaive(),
    off: shield(),
    crest: feather(),
  };
}
