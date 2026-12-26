import { transform, type Vec3 } from "@crystal/geometry";
import { blue, chrome, gold, Model, milk, orange, path, seal, snow } from "../marina/model.ts";
import { road } from "../road.ts";
import { terracePoint } from "../town/terrain.ts";

function platform(d: number) {
  const center = terracePoint(d, -18.3, 0.22);
  const open = d === 24 || d === 1827;
  return { d, open, rows: open ? 4 : 8, model: transform(center, [0, road(d).yaw, 0]) };
}
export const stands = [0.4, 24, 104, 169.6, 1762.5, 1784, 1805.1, 1827].map(platform);
export type Stand = (typeof stands)[number];
export function point({ model: m }: Stand, x: number, y: number, z: number): Vec3 {
  return [m[12] + x * m[0] + z * m[8], m[13] + y, m[14] + x * m[2] + z * m[10]];
}

const frame: Vec3 = [0.171, 0.211, 0.247];
const charcoal: Vec3 = [0.035, 0.048, 0.068];
const trim: Vec3 = [0.997, 0.232, 0.037];

export const tier = (i: number) => ({ x: 4.618 - 0.971 * i, y: 1.195 + 0.475 * i });

function terraces(m: Model, rows: number) {
  for (let i = 0; i < rows; i++) {
    const { x, y } = tier(i);
    m.block("rubber", charcoal, [x, y - 0.242, 0], [0.971, 0.484, 19.21]);
    m.block("metal", chrome, [x + 0.49, y - 0.047, 0], [0.041, 0.079, 19.237]);
    for (const z of [-8.72, 0, 8.72]) {
      m.block("enamel", frame, [x + 0.221, y + 0.093, z], [0.491, 0.186, 1.18]);
      m.block("enamel", gold, [x + 0.464, y + 0.115, z], [0.034, 0.137, 1.196]);
    }
    for (const side of [-1, 1]) {
      const z = side * 9.62;
      m.line(
        "metal",
        chrome,
        [
          [x, y - 0.333, z],
          [x, y + 1.017, z],
        ],
        0.043,
      );
    }
    for (const post of [-4.43, 4.43]) {
      m.block("enamel", blue, [x - 0.329, y + 0.175, post], [0.289, 0.35, 7.147]);
      m.block(
        "enamel",
        i === 0 ? orange : seal,
        [x - 0.497, y + 0.426, post],
        [0.081, 0.462, 7.135],
      );
    }
  }
  const last = tier(rows - 1);
  for (const side of [-1, 1]) {
    const z = side * 9.62;
    for (const rise of [0.536, 1.027]) {
      m.line(
        "metal",
        chrome,
        [
          [tier(0).x + 0.168, tier(0).y + rise, z],
          [last.x - 0.067, last.y + rise, z],
        ],
        0.052,
      );
    }
  }
  if (rows < 8) {
    const back = last.x - 0.542;
    for (let i = -5; i <= 5; i++) {
      const z = 1.886 * i;
      m.line(
        "metal",
        frame,
        [
          [back, -1.21, z],
          [back, last.y + 1.09, z],
        ],
        0.091,
      );
      m.line(
        "metal",
        frame,
        [
          [back, -0.72, z],
          [4.889, 0.914, z],
        ],
        0.052,
      );
      m.line(
        "metal",
        chrome,
        [
          [back, last.y - 0.188, z],
          [4.896, 0.877, z],
        ],
        0.064,
      );
    }
    for (const h of [0.518, 1.089])
      m.line(
        "metal",
        chrome,
        [
          [back, last.y + h, -9.517],
          [back, last.y + h, 9.517],
        ],
        0.054,
      );
    return;
  }
  const deck = last.y + 0.25;
  m.block("rubber", charcoal, [-3.55, deck - 0.13, 0], [1.741, 0.26, 19.241]);
  for (let j = -5; j <= 5; j++)
    m.line(
      "metal",
      chrome,
      [
        [-4.41, deck, 1.926 * j],
        [-4.41, deck + 1.137, 1.926 * j],
      ],
      0.058,
    );
  for (const h of [0.556, 1.136])
    m.line(
      "metal",
      chrome,
      [
        [-4.41, deck + h, -9.666],
        [-4.41, deck + h, 9.666],
      ],
      0.047,
    );
}

function rack(m: Model) {
  for (const z of [-9.37, -4.823, 0, 4.823, 9.37]) {
    for (const x of [4.61, 1.771, -1.058, -4.36]) {
      const h = (4.61 - x) * 0.478 + 0.96;
      m.block("metal", frame, [x, h * 0.5 - 0.601, z], [0.195, h + 1.103, 0.195]);
    }
    for (const lift of [0.0, 0.42]) {
      m.line(
        "metal",
        chrome,
        [
          [4.688, 0.556 + lift, z],
          [-4.781, 5.1 + lift, z],
        ],
        0.093,
      );
    }
    m.line(
      "metal",
      chrome,
      [
        [-4.632, -0.86, z],
        [1.774, 2.128, z],
      ],
      0.057,
    );
    m.line(
      "metal",
      chrome,
      [
        [-4.318, 3.946, z],
        [1.754, -0.77, z],
      ],
      0.059,
    );
  }
  for (const side of [-1, 1]) {
    const z = side * 5.682;
    const apex: Vec3 = [-3.868, 11.643, z];
    m.line("metal", milk, [[-4.468, -1.21, z], apex], 0.212, 10);
    m.line("metal", chrome, [[-6.637, -1.166, z], apex], 0.105);
    m.line(
      "metal",
      chrome,
      [
        [-6.637, -1.192, z],
        [-4.242, 5.346, z],
      ],
      0.101,
    );
    m.column("light", orange, [-3.868, 11.853, z], 0.223, 0.143);
    for (const tip of [-1, 1]) {
      m.line("metal", chrome, [apex, wing(1, (z + tip * 3.873) / 19.804 + 0.5)], 0.039);
    }
  }
}

function wing(u: number, v: number): Vec3 {
  const lift = Math.cos(v * 2 * Math.PI) * 0.624;
  return [
    -4.811 + u * (10.657 + 0.431 * lift),
    6.561 + u * 1.069 + Math.sin(u * Math.PI) * 0.948 + lift * (0.34 + u * 0.66),
    19.804 * (v - 0.5),
  ];
}

function canopy(m: Model) {
  m.skin("canvas", snow, 14, 26, wing);
  for (let i = 0; i <= 6; i++) {
    const v = i / 6;
    m.line(
      "metal",
      milk,
      path(12, (u) => wing(u, v)),
      0.122,
    );
    const rear = wing(0, v),
      tip = wing(1, v);
    m.line("metal", frame, [[rear[0], rear[1] - 0.48, rear[2]], tip], 0.064);
    for (let k = 0; k < 6; k++) {
      const a = k / 6,
        b = (k + 0.5) / 6;
      m.line(
        "metal",
        chrome,
        [
          wing(a, v),
          [
            rear[0] + (tip[0] - rear[0]) * b,
            rear[1] - 0.48 + (tip[1] - rear[1] + 0.48) * b,
            rear[2],
          ],
          wing(a + 1 / 6, v),
        ],
        0.036,
        4,
      );
    }
  }
  for (const [base, thick, color] of [
    [0, 0.409, blue],
    [0.41, 0.178, trim],
  ] as const) {
    m.skin("canvas", color, 1, 36, (u, v) => {
      const [x, y, z] = wing(1, v);
      return [x, y - base - thick * u, z];
    });
  }
  for (const x of [0, 1]) {
    m.line(
      "metal",
      milk,
      path(28, (v) => wing(x, v)),
      0.087,
    );
  }
  for (let k = 0; k < 8; k++) {
    const [x, y, z] = wing(0.748, (k + 0.5) / 8);
    m.block("metal", frame, [x, y - 0.28, z], [0.714, 0.167, 1.382]);
    m.block("light", milk, [x, y - 0.377, z], [0.606, 0.034, 1.239]);
  }
}

function fence(m: Model, open: boolean) {
  m.block("enamel", blue, [5.13, 0.516, 0], [0.194, 3.446, 19.485]);
  m.block("enamel", orange, [5.237, 1.168, 0], [0.031, 0.15, 19.475]);
  for (const y of [1.898, 2.367]) {
    m.line(
      "metal",
      chrome,
      [
        [5.106, y, -9.704],
        [5.106, y, 9.704],
      ],
      0.043,
    );
  }
  for (let k = -6; k <= 6; k++) {
    const z = k * 1.613;
    m.line(
      "metal",
      chrome,
      [
        [5.106, 1.324, z],
        [5.106, 2.37, z],
      ],
      0.047,
    );
    m.block("rubber", seal, [5.219, -0.356, z], [0.098, 1.68, 0.143]);
  }
  if (open) return;
  for (const side of [-1, 1]) {
    const z = side * 9.61;
    m.block("canvas", blue, [-3.793, 3.714, z], [1.689, 6.557, 0.088]);
    m.block("enamel", trim, [-2.961, 3.79, z], [0.124, 6.779, 0.109]);
    for (let i = 0; i < 4; i++) {
      m.block(
        "enamel",
        snow,
        [-3.814, 3.06 + i * 0.517, z + side * 0.065],
        [1.479, 0.234, 0.065],
        0,
        [0, 0, 0.27],
      );
    }
  }
}

export function grandstand(open = false) {
  const m = new Model();
  terraces(m, open ? 4 : 8);
  if (!open) {
    rack(m);
    canopy(m);
  }
  fence(m, open);
  return m.mesh();
}
