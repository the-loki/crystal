import { surface } from "@crystal/geometry";
import { gunwale, hull, rail } from "./hull.ts";
import {
  blue,
  type Color,
  chrome,
  glass,
  gold,
  Model,
  milk,
  mix,
  orange,
  path,
  seal,
  snow,
  type Vec3,
  wood,
} from "./model.ts";
import { type Fleet, moored } from "./motion.ts";

export const cutter = { length: 62.4, beam: 11.73, height: 3.71 };
const graphite: Color = [0.016, 0.026, 0.041];
const copper: Color = [0.795, 0.322, 0.071];

function cabin(m: Model) {
  const section = (z: number, t: number): Vec3 => [
    Math.sin(t) * 4.48 * Math.sqrt(1 - z * z),
    3.01 + Math.cos(t) * 2.91 * Math.sqrt(1 - z * z),
    z * 20.8 - 1.96,
  ];
  m.skin("glass", glass, 14, 17, (u, v) => section((2 * v - 1) * 0.9975, Math.PI * (u - 0.5)));
  for (const side of [-1, 1]) {
    for (const t of [0.098, 0.509, 1.118]) {
      m.line(
        "enamel",
        milk,
        path(22, (q) => section((2 * q - 1) * 0.9975, t * side)),
        0.111,
        4,
      );
    }
    for (let i = 0; i < 9; i++) {
      m.line(
        "metal",
        chrome,
        path(8, (q) => section(0.205 * (i - 4), side * mix(0.13, 1.341, q))),
        0.067,
        4,
      );
    }
    m.line(
      "metal",
      copper,
      path(26, (q) => gunwale(cutter, q, side, -0.376)),
      0.104,
      4,
    );
    m.line(
      "enamel",
      seal,
      path(32, (q) => gunwale(cutter, q * 0.7 + 0.083, side, -0.77)),
      0.195,
      4,
    );
    for (let j = 0; j < 19; j++) {
      const [x, y, z] = gunwale(cutter, 0.079 + j * 0.0388, side, -0.805);
      m.block("glass", glass, [x * 0.982, y, z], [0.469, 0.376, 1.658]);
    }
    for (const z of [-26.8, 23.76]) {
      m.block("plank", wood, [side * 1.899, 3.716, z], [2.689, 0.373, 3.567]);
      m.block("canvas", milk, [side * 1.899, 4.03, z], [2.61, 0.273, 3.471]);
    }
  }
  m.block("glass", glass, [0, 4.64, -10.27], [7.439, 3.01, 6.22], 0.696);
  m.block("enamel", snow, [0, 6.127, -10.32], [8.61, 0.435, 7.728], 0.199);
  m.block("enamel", milk, [0, 3.209, -29.956], [8.866, 0.329, 4.744], 0.159);
  for (const side of [-1, 1]) {
    m.oval("canvas", orange, [2.72 * side, 6.566, -11.074], [0.756, 0.265, 1.863]);
    m.oval("enamel", milk, [2.74 * side, 6.738, -8.191], [0.549, 0.627, 0.549]);
  }
}

// Each of the five panels hangs from curved yards on a single raked carbon mast.
function wings(m: Model, z: number, height: number) {
  const level = (v: number) => mix(8.23, height - 0.96, v);
  const rake = (y: number) => z - 0.109 * (y - 4);
  const turn = z * 0.012 + 0.237;
  const airfoil = (u: number, v: number, belly: number): Vec3 => {
    const wing = 2 * u - 1;
    const span = 8.678 - 5.618 * v ** 2.239;
    const y = level(v) + 0.854 * wing * wing + wing * 1.131;
    const depth = (1 - wing * wing) * (span * 0.327 + belly);
    return [depth + turn * wing * span, y, rake(y) + wing * span];
  };
  m.line(
    "metal",
    graphite,
    [
      [0, 3.27, z],
      [0, height + 1.67, rake(height + 1.67)],
    ],
    0.249,
    8,
  );
  m.oval("light", gold, [0, height + 1.792, rake(height + 1.792)], [0.219, 0.233, 0.219]);
  for (let i = 0; i <= 5; i++) {
    const v = i * 0.2;
    m.line(
      "metal",
      graphite,
      path(12, (u) => airfoil(u, v, 0)),
      0.105,
      4,
    );
    m.line("metal", chrome, [[0, level(v), rake(level(v))], airfoil(0.5, v, 0)], 0.17, 4);
    if (i < 5) {
      const canvas = surface(14, 6, (u, q) =>
        airfoil(u, v + mix(0.002, 0.198, q), 1.266 * Math.sin(q * Math.PI)),
      );
      for (let j = 7; j < canvas.vertices.length; j += 12)
        canvas.vertices[j] = v + mix(0.002, 0.198, canvas.vertices[j]);
      m.part(z < 0 ? "aft" : z === 0 ? "main" : "fore", milk, canvas);
    }
  }
  m.skin("canvas", orange, 13, 2, (u, v) => [
    2.42 * u + 0.384 * Math.sin(8.2 * u),
    height + 1.44 - 0.48 * u - v * (1.223 - 0.839 * u),
    rake(height) - 4.881 * u,
  ]);
}

export function regattaFlagship() {
  const m = new Model();
  hull(m, cutter, blue, 26);
  rail(m, cutter, 0.02, 0.927, 15, 1.17, 0.047);
  cabin(m);
  wings(m, -18, 37.69);
  wings(m, 0, 48.23);
  wings(m, 18, 43.58);
  m.line(
    "metal",
    graphite,
    [
      [0, 43.49, 13.64],
      [0, 4.161, 31.11],
    ],
    0.083,
  );
  m.line(
    "metal",
    graphite,
    [
      [0, 37.49, -21.65],
      [0, 3.389, -30.328],
    ],
    0.083,
  );
  return m.mesh();
}

export function finishFleet(flag: Fleet, sloops: Fleet, sails: Fleet) {
  flag.add("regatta/flag", moored(-567, 1962, 0.189, 1, -0.046), 1295);
  for (const [i, [x, z, yaw, size, tint]] of (
    [
      [-456, 1953, 0.61, 1.211, [0.015, 0.298, 0.537]],
      [-686, 1937, -0.606, 1.58, [0.884, 0.173, 0.029]],
      [-397, 1963, 0.173, 0.931, [0.059, 0.618, 0.589]],
    ] as const
  ).entries()) {
    const pose = moored(x, z, yaw, size, 0.06);
    sloops.add(`regatta/escort/${i}`, pose, 1190);
    sails.add(`regatta/sails/${i}`, pose, 1190, 0, tint);
  }
}
