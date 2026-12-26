import { cylinder, lathe, torus, transform } from "@crystal/geometry";
import { side } from "./body.ts";
import { badge, face, honeycomb, panel } from "./fascia.ts";
import {
  type Color,
  curve,
  dark,
  gold,
  grey,
  half,
  ink,
  type Kit,
  mix,
  path,
  smooth,
  steel,
  tau,
  type Vec3,
} from "./kit.ts";
import { letters } from "./type.ts";

const carbon: Color = [0.025, 0.029, 0.036];
const lens: Color = [0.154, 0.003, 0.005];
const led: Color = [1, 0.008, 0.001];
const hot: Color = [1, 0.072, 0.012];
const at = (x: number, y: number, offset = 0.023) => face(-1, x, y, offset);
const glow = (x: number) => 0.671 + 0.069 * smooth(0.11, 0.815, x);

function taillamps(kit: Kit) {
  const n = kit.detail(52, 16);
  const lower = (u: number) => [u * 0.812, 0.562 + 0.035 * (1 - u) ** 2] as const;
  const upper = (u: number) => [u * 0.91, 0.749 + 0.041 * Math.sin((u * Math.PI) / 1.4)] as const;
  const frame = panel(kit, -1, "trim", lower, upper, 0.013, [0.006, 0.008, 0.012]);
  kit.line(
    "trim",
    path(n, (t) => frame(t, 1)),
    0.013,
    dark,
  );
  kit.line(
    "trim",
    path(n, (t) => frame(t, 0)),
    0.012,
    dark,
  );
  kit.line(
    "trim",
    path(10, (t) => frame(1, t)),
    0.013,
    dark,
  );
  const top = path(n, (t) => at(0.091 + t * 0.768, glow(t * 0.768 + 0.091), 0.035));
  const hook = curve(
    [
      [0.861, 0.74, 0],
      [0.888, 0.727, 0],
      [0.869, 0.689, 0],
      [0.823, 0.635, 0],
      [0.78, 0.612, 0],
      [0.56, 0.609, 0],
    ],
    kit.detail(7, 3),
  );
  const stripe = [...top, ...hook.slice(1).map(([x, y]) => at(x, y, 0.035))];
  kit.line("trim", stripe, 0.027, lens, 10);
  kit.line(
    "rear",
    stripe.map(([x, y, z]) => [x, y, z - 0.019]),
    0.012,
    led,
    8,
  );
  kit.line(
    "rear",
    stripe.map(([x, y, z]) => [x, y + 0.006, z - 0.025]),
    0.004,
    hot,
    6,
  );
  if (!kit.hero) return;
  for (let i = 0; i < 17; i++) {
    const strength = 0.074 + (0.073 * i) / 16;
    const diode: Color = [strength, 0.0012, 0.0004];
    for (const j of [0, 1]) {
      const u = 0.454 + i * 0.02 + j * 0.008;
      const h = 0.642 + j * 0.022 + (0.006 * i) / 16;
      kit.line("rear", [at(u, h, 0.041), at(u + 0.004, h + 0.013, 0.041)], 0.0048, diode, 6);
    }
    const x = 0.46 + i * 0.02,
      y = glow(x) - 0.034;
    kit.line(
      "trim",
      [at(x, y, 0.034), at(x - 0.022, 0.625, 0.034)],
      0.006,
      [0.308, 0.008, 0.012],
      6,
    );
  }
  kit.line(
    "rear",
    path(32, (u) => at(0.158 + u * 0.326, 0.65 + u * 0.024, 0.032)),
    0.0036,
    led,
  );
  kit.line(
    "gold",
    path(n, (t) => at(0.1 + 0.732 * t, 0.754 + 0.041 * Math.sin(t * 2.243), 0.032)),
    0.0025,
    gold,
  );
}

function cooling(kit: Kit) {
  const vent = panel(
    kit,
    -1,
    "trim",
    (u) => [0.195 + 0.53 * u, 0.305 + 0.031 * u],
    (u) => [0.25 + 0.562 * u, 0.544 + 0.006 * u],
    0.012,
    ink,
  );
  for (const i of [0, 1]) {
    kit.line(
      "carbon",
      path(26, (u) => vent(u, i)),
      0.015,
      carbon,
    );
  }
  kit.line(
    "carbon",
    path(10, (t) => vent(1, t)),
    0.016,
    carbon,
  );
  honeycomb(kit, -1, 0.254, 0.339, 15, 6, 0.022, 0.024, (x, y) => x < 0.71 + (y - 0.306) * 0.382);
  for (const x of [0.625, 0.694]) {
    kit.patch(
      "carbon",
      2,
      5,
      (u, v) => at(x + v * 0.077, 0.325 + 0.208 * v, 0.027 + u * 0.036),
      carbon,
    );
    kit.line("metal", [at(x, 0.325, 0.063), at(x + 0.077, 0.533, 0.063)], 0.0035, grey);
  }
  kit.line(
    "trim",
    path(16, (u) => at(0.64 + u * 0.175, 0.286 + u * 0.027, 0.015)),
    0.012,
    lens,
  );
  kit.line(
    "rear",
    path(16, (u) => at(0.65 + u * 0.156, 0.287 + u * 0.025, 0.024)),
    0.0065,
    led,
  );
}

function quarter(kit: Kit) {
  const relief = (u: number, v: number, out = 0) => {
    const z = mix(-2.225 + 0.096 * v, -1.885 + 0.031 * v, u);
    const y = mix(0.232 - 0.028 * u, 0.451 + 0.089 * u, v);
    return side(z, y, 0.006 + out);
  };
  kit.patch("trim", 13, 16, (u, v) => relief(u, v), ink);
  for (const edge of [0, 1]) {
    kit.line(
      "carbon",
      path(15, (u) => relief(u, edge)),
      0.011,
      carbon,
    );
    kit.line(
      "carbon",
      path(16, (v) => relief(edge, v)),
      0.009,
      carbon,
    );
  }
  for (let j = 0; j < 4; j++) {
    const t = 0.16 + j * 0.204;
    kit.patch(
      "carbon",
      16,
      3,
      (u, v) => relief(0.068 + u * 0.856, t + v * 0.081, v * 0.014),
      carbon,
    );
    if (kit.hero)
      kit.line(
        "metal",
        path(15, (u) => relief(0.068 + u * 0.856, t + 0.081, 0.014)),
        0.003,
        grey,
      );
  }
  const edge = (u: number, v: number) => {
    const z = mix(-2.255, -1.814, u);
    return side(z, 0.129 + 0.053 * v + 0.033 * (1 - u), 0.051 - 0.016 * v);
  };
  kit.patch("carbon", 20, 2, edge, carbon);
  kit.strip(
    "carbon",
    path(18, (u) => edge(u, 0)),
    path(18, (u) => side(mix(-2.255, -1.814, u), 0.148, -0.097)),
    carbon,
  );
  kit.line(
    "carbon",
    path(18, (u) => edge(u, 1)),
    0.017,
    carbon,
  );
  kit.line(
    "gold",
    path(18, (u) => {
      const [x, y, z] = edge(u, 1);
      return [x + 0.014, y + 0.006, z];
    }),
    0.0034,
    gold,
  );
}

function plate(kit: Kit) {
  kit.block("trim", [0, 0.451, -2.28], [0.534, 0.208, 0.072], dark, 0.025);
  kit.block("metal", [0, 0.451, -2.317], [0.483, 0.141, 0.015], grey, 0.007);
  kit.block("trim", [0, 0.451, -2.327], [0.469, 0.127, 0.012], ink, 0.005);
  for (const x of [-0.216, 0.216]) {
    kit.block("gold", [x, 0.451, -2.337], [0.01, 0.099, 0.007], gold, 0.003);
    for (const y of [0.403, 0.499])
      kit.block("metal", [x * 0.923, y, -2.337], [0.009, 0.009, 0.006], steel, 0.003);
  }
  letters(
    kit,
    "metal",
    "SALTLINE",
    (u, v) => [mix(0.187, -0.187, u), 0.421 + v * 0.061, -2.337],
    0.0046,
    [1, 0.978, 0.84],
  );
  kit.block("beam", [0, 0.534, -2.328], [0.184, 0.005, 0.008], [0.42, 0.36, 0.29], 0.002);
}

function recoveryEye(kit: Kit) {
  const red: Color = [0.785, 0.021, 0.004];
  const x = 0.413;
  kit.add(
    "metal",
    cylinder(0.029, 0.029, 0.108, 6),
    transform([x, 0.478, -2.281], [-half, 0, 0]),
    grey,
  );
  kit.add(
    "metal",
    cylinder(0.023, 0.022, 0.035, 16),
    transform([x, 0.478, -2.339], [-half, 0, 0]),
    steel,
  );
  kit.block("trim", [x, 0.473, -2.362], [0.042, 0.032, 0.045], red, 0.008);
  kit.add(
    "trim",
    torus(0.042, 0.009, 38, 10),
    transform([x, 0.425, -2.382], [-half - 0.36, 0, 0]),
    red,
  );
  kit.block("metal", [x, 0.469, -2.374], [0.054, 0.017, 0.018], steel, 0.006);
}

function exhaust(kit: Kit) {
  const z = -2.319,
    h = 0.254;
  const m = transform([0.105, h, z], [-half, 0, 0], [1, 1, 0.786]);
  const temper: Color[] = [
    [0.084, 0.073, 0.059],
    [0.3, 0.162, 0.043],
    [0.528, 0.312, 0.103],
    [0.189, 0.091, 0.149],
    [0.087, 0.126, 0.225],
    [0.303, 0.365, 0.481],
    [0.728, 0.672, 0.501],
    [0.274, 0.244, 0.188],
    [0.043, 0.049, 0.057],
  ];
  // The rolled lip and the heat bands share a single surface.
  kit.add(
    "metal",
    lathe(
      [
        [0.093, -0.084],
        [0.093, -0.015],
        [0.093, 0.001],
        [0.093, 0.012],
        [0.092, 0.022],
        [0.089, 0.029],
        [0.085, 0.031],
        [0.078, 0.03],
        [0.074, 0.023],
      ],
      kit.detail(64, 18),
      (_, v) => temper[Math.round(v * (temper.length - 1))],
    ),
    m,
  );
  kit.add(
    "trim",
    lathe(
      [
        [0.074, 0.023],
        [0.069, -0.072],
      ],
      kit.detail(64, 18),
      ink,
    ),
    m,
  );
  kit.add(
    "thrust",
    cylinder(0.072, 0.072, 0.007, kit.detail(48, 16)),
    transform([0.105, h, z + 0.041], [-half, 0, 0], [1, 1, 0.78]),
    ink,
  );
  if (!kit.hero) return;
  kit.add(
    "metal",
    lathe(
      [
        [0.058, -0.038],
        [0.061, 0.012],
        [0.061, 0.019],
        [0.057, 0.016],
        [0.054, -0.04],
      ],
      64,
      (_, v) => (v === 0.5 ? [0.56, 0.326, 0.143] : [0.076, 0.083, 0.105]),
    ),
    m,
  );
  for (let i = 0; i < 20; i++) {
    const pos = (offset: number, r: number, out: number): Vec3 => {
      const a = ((i + offset) * tau) / 20;
      return [0.105 + r * Math.cos(a), h + 0.786 * r * Math.sin(a), z - out];
    };
    kit.patch(
      "metal",
      2,
      2,
      (u, v) => pos(0.62 * u + 0.32 * v, 0.061 + 0.012 * v, 0.011 - 0.013 * v),
      grey,
    );
  }
}

function diffuser(kit: Kit) {
  panel(
    kit,
    -1,
    "carbon",
    (u) => [u * 0.861, 0.12 + 0.028 * u],
    (u) => [u * 0.856, 0.376 - 0.106 * smooth(0.176, 0.38, u)],
    0.026,
    carbon,
  );
  kit.line(
    "carbon",
    path(42, (u) => at(0.873 * u, 0.143 + 0.07 * u ** 3, 0.065)),
    0.026,
    carbon,
  );
  kit.line(
    "gold",
    path(42, (u) => at(0.862 * u, 0.141 + 0.072 * u ** 3, 0.091)),
    0.0038,
    gold,
  );
  kit.patch(
    "carbon",
    30,
    4,
    (u, v) => [
      0.86 * u,
      0.124 + 0.065 * u ** 3 + 0.022 * v,
      mix(-1.87, at(0.86 * u, 0.124, 0.062)[2], v),
    ],
    carbon,
  );
  for (const x of [0.252, 0.398, 0.561, 0.748, 0.852]) {
    const point = (v: number) => at(x + 0.031 * v, 0.092 + 0.15 * v, 0.08 - 0.032 * v);
    const back = [point(0), point(1)];
    const fwd: Vec3[] = [
      [x, 0.136, -1.871],
      [x, 0.182, -1.871],
    ];
    kit.strip("carbon", back, fwd, carbon);
    kit.line("trim", back, 0.011, dark);
    if (kit.hero) kit.line("metal", [back[0], fwd[0]], 0.005, grey);
  }
}
export function tail(kit: Kit) {
  kit.both(() => {
    taillamps(kit);
    cooling(kit);
    quarter(kit);
    diffuser(kit);
    exhaust(kit);
  });
  badge(kit, (x, y) => at(x, y + 0.683, 0.052), 0.078);
  plate(kit);
  if (kit.hero) recoveryEye(kit);
}
