import {
  type Color,
  curve,
  dark,
  gold,
  ink,
  type Kit,
  mix,
  path,
  steel,
  type Vec3,
} from "./kit.ts";

const ivory: Color = [0.922, 0.887, 0.773];
const suit: Color = [0.025, 0.04, 0.062];
const fire: Color = [0.875, 0.092, 0.019];
const center = 0.327;

function helmet(kit: Kit) {
  const y = 1.003,
    z = -0.09;
  const visor = (u: number, v: number, offset = 0): Vec3 => {
    const a = (u - 0.5) * 2.893;
    const level = mix(-0.021 + 0.016 * a * a, 0.056 - 0.009 * a * a, v);
    const r = Math.sqrt(1 - (level / 0.134) ** 2) + offset + 0.012 * Math.sin(Math.PI * v);
    return [center + 0.123 * r * Math.sin(a), y + level, z + 0.149 * r * Math.cos(a)];
  };
  kit.oval("trim", [center, y, z], [0.118, 0.134, 0.14], ivory);
  kit.oval("trim", [center, 0.951, -0.051], [0.113, 0.074, 0.114], ivory, [0.18, 0, 0]);
  kit.patch("metal", 42, 8, visor, [0.013, 0.031, 0.05]);
  if (!kit.hero) return;
  for (const v of [0, 1])
    kit.line(
      "trim",
      path(42, (t) => visor(t, v)),
      0.006,
      ink,
    );
  kit.line(
    "gold",
    path(42, (t) => visor(t, 0.87, 0.018)),
    0.0034,
    gold,
  );
  kit.line(
    "trim",
    path(28, (t) => [
      center + 0.084 * (t - 0.5),
      0.96 + 0.006 * Math.cos(t * Math.PI * 2),
      0.061 - 0.14 * (t - 0.5) ** 2 * 0.25,
    ]),
    0.004,
    ink,
  );
  for (const s of [-1, 1]) {
    const ribbon = (u: number, v: number): Vec3 => {
      const t = mix(0.45, 3.756, u);
      const dx = 0.13 + v * 0.204;
      const r = Math.sqrt(1 - dx * dx);
      return [center + s * 0.119 * dx, y + 0.135 * r * Math.sin(t), z + 0.142 * r * Math.cos(t)];
    };
    kit.patch("trim", 36, 4, ribbon, fire);
    kit.line(
      "gold",
      path(30, (t) => ribbon(t, 1)),
      0.0026,
      gold,
    );
    kit.oval("trim", [center + s * 0.119, 1.023, -0.074], [0.011, 0.022, 0.022], dark);
    kit.oval("metal", [center + s * 0.129, 1.023, -0.074], [0.004, 0.013, 0.013], steel);
    kit.line(
      "trim",
      curve(
        [
          [center + s * 0.107, 0.971, -0.038],
          [center + s * 0.09, 0.947, 0.017],
          [center + s * 0.056, 0.931, 0.04],
        ],
        4,
      ),
      0.006,
      fire,
    );
  }
}

function arms(kit: Kit, sign: number) {
  const shoulder: Vec3 = [center + sign * 0.136, 0.864, -0.126];
  const elbow: Vec3 = [center + sign * 0.182, 0.763, 0.065];
  const hand: Vec3 = [center + sign * 0.115, 0.857, 0.26];
  if (!kit.hero) {
    kit.line("trim", [shoulder, elbow, hand], 0.049, suit);
    kit.oval("trim", hand, [0.039, 0.05, 0.046], ivory);
    return;
  }
  const sleeve = curve([
    shoulder,
    [center + sign * 0.182, 0.816, -0.036],
    elbow,
    [center + sign * 0.151, 0.807, 0.174],
    hand,
  ]);
  kit.line("trim", sleeve, 0.048, suit, 12);
  kit.oval("trim", shoulder, [0.071, 0.063, 0.083], suit);
  kit.line("trim", sleeve.slice(-6, -3), 0.051, fire, 12);
  kit.oval("trim", hand, [0.038, 0.048, 0.046], ivory, [-0.14, 0, 0.224 * sign]);
  kit.oval("trim", [center + sign * 0.114, 0.852, 0.23], [0.033, 0.033, 0.021], dark);
  kit.line(
    "gold",
    [
      [center + sign * 0.107, 0.845, 0.21],
      [center + sign * 0.114, 0.86, 0.209],
      [center + sign * 0.13, 0.862, 0.213],
    ],
    0.0036,
    gold,
  );
  for (const i of [0, 1, 2])
    kit.line(
      "trim",
      path(5, (t) => [
        center + sign * (0.104 + 0.026 * t),
        0.841 + 0.012 * i,
        0.303 - 0.019 * t * t,
      ]),
      0.0021,
      dark,
      5,
    );
}

export function driver(kit: Kit) {
  kit.oval("trim", [center, 0.767, -0.123], [0.178, 0.172, 0.12], suit);
  kit.block("trim", [center, 0.867, -0.131], [0.146, 0.142, 0.142], dark, 0.046);
  for (const s of [-1, 1]) {
    kit.line(
      "trim",
      curve([
        [center + s * 0.094, 0.907, -0.21],
        [center + s * 0.098, 0.917, -0.143],
        [center + s * 0.078, 0.86, -0.047],
        [center + s * 0.047, 0.736, 0.009],
      ]),
      0.019,
      fire,
    );
    arms(kit, s);
  }
  helmet(kit);
}
