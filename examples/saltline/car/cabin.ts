import { torus, transform } from "@crystal/geometry";
import { deck, profile } from "./body.ts";
import { driver } from "./driver.ts";
import { powertrain } from "./engine.ts";
import {
  blend,
  type Color,
  dark,
  gold,
  half,
  ink,
  type Kit,
  mix,
  path,
  steel,
  type Vec3,
} from "./kit.ts";
import { letters } from "./type.ts";

const tint: Color = [0.037, 0.083, 0.111];
const black: Color = [0.012, 0.016, 0.021];
const fabric: Color = [0.045, 0.047, 0.052, 0.8];
const scarlet: Color = [0.68, 0.065, 0.024];

function contact(z: number, x: number): Vec3 {
  return deck(z, x / profile(z, 1), 0.004);
}
function roof(t: number, v: number): Vec3 {
  const x = t * (mix(0.549, 0.562, v) + 0.009 * Math.sin(v * Math.PI));
  const z = mix(-0.642 + 0.044 * t * t, 0.214 - 0.098 * t * t, v);
  const y = mix(1.159, 1.168, v) + 0.026 * Math.sin(v * Math.PI) - 0.039 * t * t - 0.024 * t ** 8;
  return [x, y, z];
}
function lift(a: Vec3, b: Vec3, t: number, h: number, x = 0): Vec3 {
  const [px, y, z] = blend(a, b, t);
  const s = Math.sin(t * Math.PI);
  return [px + x * s, y + h * s, z];
}
function front(t: number, v: number) {
  return lift(contact(1.075 - 0.369 * t * t, 0.715 * t), roof(t, 1), v, 0.038, 0.008 * t);
}
function aft(t: number, v: number) {
  return lift(contact(-1.516 + 0.106 * t * t, 0.478 * t), roof(t, 0), v, 0.029);
}
function side(u: number, v: number) {
  const sill = contact(mix(-0.982, 0.706, u), mix(0.724, 0.715, u) + 0.014 * Math.sin(u * Math.PI));
  return lift(sill, roof(1, u), v, mix(0.029, 0.038, u), mix(0.023, 0.008, u));
}

function frame(kit: Kit) {
  const n = kit.detail(46, 18);
  kit.both(() => {
    kit.patch("paint", 12, 28, (u, v) => roof(mix(0.808, 1, u), v));
    kit.patch("carbon", 30, 28, (u, v) => roof(0.808 * u, v), black);
    kit.patch("glass", 38, 24, (u, v) => front(u, v * 0.834), tint);
    kit.patch("trim", 38, 6, (u, v) => front(u, 0.834 + v * 0.166), [0.009, 0.019, 0.024]);
    kit.patch("glass", 30, 16, side, tint);
    kit.patch("glass", 30, 16, aft, tint);
    kit.patch("paint", 21, 24, (u, v) => {
      const [x, y, z] = blend(aft(1, v), side(0, v), u);
      const s = Math.sin(u * Math.PI) * (1 - v);
      return [x + 0.065 * s, y + 0.091 * s, z];
    });
    kit.patch("paint", 24, 6, (u, v) => {
      const [x, y, z] = blend(aft(1, 0), side(0, 0), u);
      const s = Math.sin(u * Math.PI);
      return [x + 0.065 * s, y + 0.091 * s - 0.14 * v, z];
    });
    for (const boundary of [
      (t: number) => front(t, 0),
      (t: number) => aft(t, 0),
      (t: number) => side(t, 0),
    ]) {
      kit.line("trim", path(n, boundary), 0.019, dark);
    }
    kit.line(
      "trim",
      path(n, (t) => front(1, t)),
      0.034,
      black,
    );
    kit.line(
      "paint",
      path(n, (t) => {
        const [x, y, z] = front(1, t);
        return [x + 0.014, y + 0.014, z];
      }),
      0.021,
    );
    kit.line(
      "trim",
      path(n, (t) => side(t, 1)),
      0.015,
      dark,
    );
    kit.line(
      "paint",
      path(n, (t) => aft(1, t)),
      0.036,
    );
    kit.line(
      "trim",
      path(n, (t) => side(0, t)),
      0.014,
      black,
    );
    kit.line(
      "gold",
      path(n, (t) => {
        const [x, y, z] = roof(0.82, t);
        return [x, y + 0.002, z];
      }),
      0.003,
      gold,
    );
    for (const e of [0, 1])
      kit.line(
        "trim",
        path(n, (t) => roof(t, e)),
        0.014,
        dark,
      );
    if (kit.hero) {
      kit.line(
        "trim",
        path(10, (t) => side(0.201, t)),
        0.014,
        black,
      );
      kit.line(
        "metal",
        path(n, (t) => {
          const [x, y, z] = side(t, 0);
          return [x + 0.016, y + 0.006, z];
        }),
        0.004,
        [0.27, 0.275, 0.28],
      );
    }
  });
}

function telemetry(kit: Kit) {
  const mark = (t: number, v: number): Vec3 => {
    const sign = Math.sign(t);
    const [x, y, z] = front(Math.abs(t), v);
    return [sign * x, y + 0.003, z + 0.002];
  };
  letters(
    kit,
    "trim",
    "NOVA 07",
    (u, v) => mark((u - 0.5) * 0.806 + 0.028 * (v - 0.5), 0.875 + 0.083 * v),
    0.0056,
    [0.987, 0.845, 0.629],
    3,
  );
  kit.both(() => {
    for (const t of [0.517, 0.589]) {
      kit.line("gold", [mark(t, 0.869), mark(t + 0.047, 0.956)], 0.009, gold);
    }
    kit.patch(
      "trim",
      18,
      8,
      (u, v) => {
        const z = mix(-0.581, -0.244, u);
        const arch = Math.sin(u * Math.PI) ** 0.7;
        const y = roof(0, (z + 0.642) / 0.856)[1];
        return [
          0.038 * arch * Math.cos(v * half),
          y - 0.004 + 0.086 * (1.272 - u) * arch * Math.sin(v * half),
          z,
        ];
      },
      black,
    );
  });
  kit.oval("trim", [0, 1.18, -0.446], [0.043, 0.017, 0.143], black, [-0.082, 0, 0]);
  kit.block("rear", [0, 1.211, -0.547], [0.017, 0.006, 0.012], [0.117, 0.002, 0.001]);
}

function seats(kit: Kit) {
  const angle: Vec3 = [-0.22, 0, 0];
  kit.both(() => {
    kit.block("trim", [0.34, 0.838, -0.327], [0.377, 0.405, 0.109], black, 0.049, angle);
    kit.block("trim", [0.34, 1.02, -0.375], [0.243, 0.177, 0.099], fabric, 0.043, angle);
    if (!kit.hero) return;
    kit.block("trim", [0.34, 0.846, -0.283], [0.247, 0.303, 0.063], fabric, 0.018, angle);
    for (const side of [-1, 1]) {
      kit.block(
        "trim",
        [0.34 + 0.147 * side, 0.851, -0.254],
        [0.071, 0.322, 0.117],
        dark,
        0.03,
        angle,
      );
      kit.block(
        "trim",
        [0.34 + 0.071 * side, 0.837, -0.223],
        [0.037, 0.249, 0.014],
        scarlet,
        0.004,
        angle,
      );
      kit.block(
        "metal",
        [0.34 + 0.075 * side, 0.965, -0.298],
        [0.067, 0.031, 0.025],
        steel,
        0.009,
        angle,
      );
      kit.block(
        "trim",
        [0.34 + 0.075 * side, 0.965, -0.282],
        [0.048, 0.017, 0.014],
        ink,
        0.005,
        angle,
      );
    }
    kit.line(
      "trim",
      path(28, (t) => [
        0.34 + 0.101 * Math.cos(Math.PI * t),
        1.036 + 0.056 * Math.sin(t * Math.PI),
        -0.319,
      ]),
      0.005,
      scarlet,
    );
    kit.block("gold", [0.34, 1.045, -0.319], [0.064, 0.012, 0.009], gold, 0.004);
  });
}

function cockpit(kit: Kit) {
  kit.block("trim", [0, 0.69, 0.515], [1.22, 0.121, 0.341], dark, 0.052);
  kit.block("trim", [0, 0.743, -0.55], [1.29, 0.12, 0.215], black, 0.058);
  kit.block("trim", [0, 0.72, -0.017], [0.203, 0.094, 0.86], black, 0.04);
  kit.both(() => {
    kit.patch("trim", 24, 16, (u, v) => contact(mix(-0.93, 0.86, u), v * 0.69), ink);
  });
  seats(kit);
  powertrain(kit);
  driver(kit);
  kit.add(
    "trim",
    torus(0.123, 0.016, kit.detail(40, 16), kit.detail(10, 4)),
    transform([0.327, 0.831, 0.273], [half + 0.28, 0, 0]),
    dark,
  );
  kit.block("trim", [0.327, 0.827, 0.285], [0.202, 0.052, 0.061], black, 0.02);
  if (!kit.hero) return;
  kit.block("gold", [0.327, 0.831, 0.246], [0.047, 0.018, 0.012], gold, 0.006);
  kit.oval("trim", [0.326, 0.744, 0.484], [0.202, 0.09, 0.123], black);
  kit.block("metal", [0, 0.735, 0.442], [0.198, 0.08, 0.022], ink, 0.009);
  kit.block("trim", [0, 1.023, 0.28], [0.225, 0.069, 0.051], black, 0.023);
  kit.line(
    "trim",
    [
      [0, 1.034, 0.28],
      [0, 1.126, 0.256],
    ],
    0.009,
    dark,
  );
}
export function cabin(kit: Kit) {
  frame(kit);
  if (kit.hero) telemetry(kit);
  cockpit(kit);
}
