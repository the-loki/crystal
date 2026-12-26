import { cylinder, lathe, surface as spokeGrid, transform, type Vec2 } from "@crystal/geometry";
import {
  type Color,
  dark,
  gold,
  half,
  ink,
  type Kit,
  mix,
  smooth,
  steel,
  tau,
  type Vec3,
} from "./kit.ts";
import { letters } from "./type.ts";

const sidewall: Color = [0.019, 0.021, 0.025];
const anthracite: Color = [0.108, 0.111, 0.12];
const drilled: Color = [0.002, 0.002, 0.002, 0.21];
const roll: Vec3 = [0, 0, -half];
type Finish = "brake" | "rim" | "tire" | "caliper";
function polar(x: number, r: number, a: number): Vec3 {
  return [x, r * Math.cos(a), r * Math.sin(a)];
}
function ring(kit: Kit, kind: Finish, shape: Vec2[], color: Color, n = 88) {
  kit.add(kind, lathe(shape, kit.detail(n, 32), color), transform([0, 0, 0], roll));
}
function disc(kit: Kit, kind: Finish, pos: Vec3, r: number, h: number, color: Color, n: number) {
  kit.add(kind, cylinder(r, r, h, n), transform(pos, roll), color);
}

function tire(kit: Kit) {
  const bands: Vec2[] = kit.hero
    ? [-0.065, -0.022, 0.022, 0.065].flatMap((x): Vec2[] => [
        [0.35, x - 0.006],
        [0.345, x - 0.004],
        [0.345, x + 0.004],
        [0.35, x + 0.006],
      ])
    : [];
  ring(
    kit,
    "tire",
    [
      [0.245, -0.108],
      [0.256, -0.12],
      [0.302, -0.124],
      [0.332, -0.115],
      [0.349, -0.092],
      ...bands,
      [0.35, 0.091],
      [0.348, 0.1],
      [0.342, 0.109],
      [0.334, 0.116],
      [0.302, 0.125],
      [0.285, 0.126],
      [0.266, 0.122],
      [0.248, 0.119],
    ],
    sidewall,
    kit.detail(132, 36),
  );
  if (!kit.hero) return;
  for (const rad of [0.307, 0.29, 0.264]) {
    ring(
      kit,
      "tire",
      [
        [rad + 0.001, 0.124],
        [rad, 0.127],
        [rad - 0.001, 0.124],
      ],
      [0.029, 0.033, 0.037],
    );
  }
  for (let i = 0; i < 48; i++) {
    for (const d of [-1, 1]) {
      kit.patch(
        "tire",
        6,
        1,
        (u, v) => {
          const x = d * (0.023 + 0.087 * u);
          const a = ((i + 0.6 * u + 0.156 * v + d * 0.05) * tau) / 48;
          return polar(x, 0.3503 - 0.0098 * smooth(0.78, 1, u), a);
        },
        ink,
      );
    }
    const a = (i * tau) / 48;
    kit.line("tire", [polar(0.124, 0.313, a), polar(0.119, 0.33, a + 0.026)], 0.0012, dark, 4);
  }
  for (const a of [0, Math.PI]) {
    letters(
      kit,
      "tire",
      "SALTLINE",
      (u, v) => polar(0.126, 0.271 + 0.013 * v, a + (u - 0.5) * 0.516),
      0.00086,
      [0.132, 0.127, 0.109],
    );
  }
}

function spoke(kit: Kit, angle: number, branch: number) {
  const n = kit.detail(8, 3);
  const profile = (u: number, v: number, offset: number): Vec3 => {
    const r = branch ? mix(0.079, 0.245, u) : mix(0.046, 0.104, u);
    const width = branch ? mix(0.028, 0.012, u) : mix(0.034, 0.027, u);
    const theta =
      angle + (branch ? -0.042 + branch * (0.039 + 0.145 * u * u) + 0.038 * u : -0.042 * u);
    return polar(
      0.125 + offset - 0.025 * Math.sin(((r - 0.04) * Math.PI) / 0.21) + 0.007 * (1 - Math.abs(v)),
      r,
      theta + (v * width) / r,
    );
  };
  const across = (u: number, v: number) => profile(u, v * 2 - 1, 0);
  kit.add("rim", surfaceSpoke(n, across, anthracite));
  for (const d of [-1, 1]) {
    const edge = (u: number, v: number) => profile(u, d, -0.021 * v);
    kit.add("rim", surfaceSpoke(n, edge, [0.048, 0.052, 0.065]));
    if ((branch && d === branch) || !branch) {
      const bevel = (u: number, v: number) => profile(u, d * (1 - 0.42 * v), 0.0009);
      kit.add("rim", surfaceSpoke(n, bevel, steel));
    }
  }
}

function surfaceSpoke(n: number, fn: (u: number, v: number) => Vec3, color: Color) {
  return spokeGrid(n, 2, fn, color);
}

function alloy(kit: Kit) {
  ring(
    kit,
    "rim",
    [
      [0.249, -0.117],
      [0.251, 0.114],
      [0.248, 0.124],
      [0.241, 0.126],
      [0.23, 0.116],
      [0.229, 0.081],
      [0.225, -0.105],
    ],
    anthracite,
  );
  ring(
    kit,
    "rim",
    [
      [0.247, 0.122],
      [0.246, 0.126],
      [0.242, 0.126],
      [0.24, 0.124],
    ],
    steel,
  );
  ring(
    kit,
    "rim",
    [
      [0.234, 0.121],
      [0.232, 0.124],
      [0.23, 0.121],
    ],
    gold,
  );
  const sides = kit.detail(36, 16);
  disc(kit, "rim", [0.104, 0, 0], 0.071, 0.024, anthracite, sides);
  disc(kit, "rim", [0.122, 0, 0], 0.049, 0.014, [0.044, 0.043, 0.04], sides);
  disc(kit, "rim", [0.132, 0, 0], 0.027, 0.008, gold, sides);
  disc(kit, "rim", [0.137, 0, 0], 0.021, 0.005, ink, sides);
  for (let i = 0; i < 5; i++) {
    const a = (tau * i) / 5;
    spoke(kit, a, 0);
    for (const d of [-1, 1]) spoke(kit, a, d);
    disc(kit, "rim", polar(0.128, 0.039, a + 0.47), 0.0067, 0.01, steel, 6);
  }
  if (kit.hero) {
    kit.line(
      "rim",
      [
        [0.141, 0.009, -0.012],
        [0.141, -0.006, 0],
        [0.141, 0.009, 0.012],
      ],
      0.0027,
      gold,
      5,
    );
    disc(kit, "rim", polar(0.114, 0.225, 0.34), 0.005, 0.018, dark, 8);
  }
}

function rotor(kit: Kit) {
  const sides = kit.detail(84, 30);
  disc(kit, "brake", [0.056, 0, 0], 0.193, 0.025, [0.365, 0.36, 0.352], sides);
  disc(kit, "brake", [0.071, 0, 0], 0.112, 0.009, [0.074, 0.082, 0.093], sides);
  if (kit.hero) {
    for (const r of [0.118, 0.132, 0.154, 0.182, 0.189]) {
      ring(
        kit,
        "brake",
        [
          [r + 0.0007, 0.0688],
          [r - 0.0007, 0.0688],
        ],
        [0.165, 0.166, 0.16],
      );
    }
    for (let i = 0; i < 24; i++)
      for (let d = 0; d < 3; d++) {
        const p = polar(0.0686, 0.128 + d * 0.025, (tau * i) / 24 + d * 0.046);
        disc(kit, "brake", p, 0.004, 0.0007, drilled, 6);
      }
  }
  const fire: Color = [0.98, 0.295, 0.012];
  kit.block("caliper", [0.062, 0.025, -0.153], [0.06, 0.162, 0.065], fire, 0.021, [-0.15, 0, 0]);
  if (kit.hero) {
    kit.block("caliper", [0.091, 0.022, -0.154], [0.004, 0.078, 0.023], dark, 0.001, [-0.15, 0, 0]);
    for (const k of [-1, 1])
      disc(kit, "caliper", [0.094, 0.024 + k * 0.054, -0.154 - k * 0.009], 0.006, 0.003, steel, 8);
    kit.line(
      "caliper",
      [
        [0.094, 0.001, -0.148],
        [0.094, 0.017, -0.157],
        [0.094, 0.04, -0.154],
      ],
      0.0026,
      steel,
      5,
    );
  }
}
export function wheels(kit: Kit) {
  tire(kit);
  alloy(kit);
  rotor(kit);
}
