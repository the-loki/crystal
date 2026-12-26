import { deck, profile } from "./body.ts";
import {
  type Color,
  curve,
  dark,
  gold,
  grey,
  ink,
  type Kit,
  mix,
  path,
  steel,
  type Vec3,
} from "./kit.ts";

const carbon: Color = [0.021, 0.026, 0.033];
function aerofoil(u: number, v: number, lower = 0): Vec3 {
  const x = u * (0.906 - 0.028 * (1 - v));
  const z = mix(-1.928, -2.192, v) + 0.051 * u * u;
  const y = 1.012 + 0.013 * u * u + 0.028 * v * v - 0.01 * Math.sin(v * Math.PI);
  return [x, y - lower * (0.017 + 0.014 * Math.sin(v * Math.PI)), z];
}

function swept(kit: Kit) {
  // Open tips sweep up and forward, leaving the center struts interchangeable.
  const foil = (u: number, v: number, lower = 0): Vec3 => {
    const [x, y, z] = aerofoil(u, v, lower);
    const rake = Math.max(0, (u - 0.63) / 0.37) ** 2;
    return [x, y + 0.086 * rake, z + 0.094 * rake];
  };
  const span = 13 / 16;
  for (const region of [0, 1]) {
    const sample = (u: number) => (region ? mix(span, 1, u) : u * span);
    kit.patch(
      region ? "paint" : "carbon",
      region ? 9 : 39,
      12,
      (u, v) => foil(sample(u), v),
      region ? [1, 1, 1] : carbon,
    );
  }
  kit.patch("carbon", 48, 12, (u, v) => foil(u, v, 1), dark);
  for (const v of [0, 1]) {
    kit.strip(
      "carbon",
      path(16, (u) => foil(u, v)),
      path(16, (u) => foil(u, v, 1)),
      carbon,
    );
  }
  kit.strip(
    "carbon",
    path(4, (v) => foil(1, v)),
    path(4, (v) => foil(1, v, 1)),
    dark,
  );
  const cuff = (u: number, v: number): Vec3 => {
    const [x, y, z] = foil(1, u);
    return [x - 0.023 + 0.042 * v, y - 0.056 + v * (0.08 + 0.052 * u), z + 0.021 - 0.046 * v];
  };
  kit.patch("paint", 16, 6, cuff);
  kit.line(
    "carbon",
    path(10, (t) => cuff(t, 1)),
    0.009,
    dark,
  );
  kit.line(
    "rear",
    path(10, (t) => cuff(1, t)),
    0.005,
    [0.604, 0.004, 0.001],
  );
  kit.line(
    "rear",
    path(16, (t) => {
      const [x, y, z] = foil(t * 0.207, 1);
      return [x, y - 0.008, z - 0.003];
    }),
    0.006,
    [1, 0.002, 0.001],
  );
}

function fin(kit: Kit) {
  const out = (u: number, v: number): Vec3 => [
    0.891 + 0.019 * v,
    mix(0.957 + 0.008 * u, 1.029 + 0.098 * u - 0.022 * u * u, v),
    mix(-1.821, -2.126, u) - 0.053 * v,
  ];
  kit.patch("carbon", 16, 5, out, carbon);
  kit.patch(
    "carbon",
    16,
    5,
    (u, v) => {
      const [x, y, z] = out(u, v);
      return [x - 0.016, y, z];
    },
    dark,
  );
  for (const edge of [0, 1]) {
    kit.line(
      "carbon",
      path(18, (u) => out(u, edge)),
      0.009,
      carbon,
    );
    kit.line(
      "carbon",
      path(4, (v) => out(edge, v)),
      0.009,
      carbon,
    );
  }
  kit.line(
    "gold",
    path(18, (u) => {
      const [x, y, z] = out(u, 1);
      return [x + 0.004, y + 0.006, z];
    }),
    0.004,
    gold,
  );
  kit.line("metal", [out(0.34, 0.2), out(0.65, 0.73)], 0.005, steel);
  kit.line("metal", [out(0.56, 0.2), out(0.816, 0.624)], 0.005, grey);
}

function supports(kit: Kit) {
  const foot = deck(-1.927, 0.433);
  kit.block("trim", foot, [0.098, 0.053, 0.23], dark, 0.021, [0.09, 0, 0]);
  const strut = (x: number, z: number): Vec3[] =>
    curve(
      [
        [x, 0.842, -1.844 - z],
        [x, 0.876, -1.872 - z],
        [x, 0.942, -1.998 - z],
        [x, 0.988, -2.016 - z],
      ],
      4,
    );
  const x = foot[0];
  kit.strip("carbon", strut(x, 0), strut(x, 0.103), carbon);
  kit.line("carbon", strut(x, 0), 0.012, carbon);
  kit.line("carbon", strut(x, 0.103), 0.011, carbon);
  kit.block("metal", [x, 0.988, -2.059], [0.063, 0.042, 0.174], grey, 0.016);
  if (kit.hero) {
    kit.line("gold", strut(x + 0.008, 0.099), 0.0035, gold);
    for (const dz of [-0.078, 0.058])
      kit.oval("metal", [x, 0.998, -2.041 + dz], [0.035, 0.009, 0.011], steel);
  }
}

function vent(kit: Kit) {
  const surface = (u: number, v: number, offset = 0) => {
    const z = mix(-2.073, -1.502, v);
    return deck(z, (u * (0.552 - 0.081 * v)) / profile(z, 1), 0.008 + offset);
  };
  kit.patch("trim", 24, 18, (u, v) => surface(u, v), ink);
  for (let i = 0; i < kit.detail(8, 5); i++) {
    const t = (i + 0.03) / kit.detail(8, 5);
    kit.patch("carbon", 18, 3, (u, v) => surface(u, t + v * 0.072, 0.002 + 0.018 * v), carbon);
    kit.line(
      "metal",
      path(16, (u) => surface(u, t + 0.07, 0.02)),
      0.0036,
      grey,
    );
  }
  kit.line(
    "carbon",
    path(24, (t) => surface(1, t, 0.016)),
    0.021,
    carbon,
  );
  kit.line(
    "gold",
    path(24, (t) => surface(1, t, 0.037)),
    0.0034,
    gold,
  );
  kit.line(
    "trim",
    path(24, (t) => surface(0.045, t, 0.022)),
    0.01,
    dark,
  );
}
// Consecutive stations describe the pigment and the narrow return to carbon.
// Rake the stations themselves so diagonal seams cannot step between grid rows.
const vermilion: Color = [0.91, 0.178, 0.018];
const stripe: readonly [number, Color][] = [
  [0.779, carbon],
  [0.782, gold],
  [0.796, gold],
  [0.799, carbon],
  [0.819, carbon],
  [0.822, vermilion],
  [0.867, vermilion],
  [0.87, carbon],
  [0.89, carbon],
  [0.893, gold],
  [0.907, gold],
  [0.91, carbon],
];
function span(u: number, v: number) {
  const station = stripe[Math.round(u * 48) - 34];
  return station ? station[0] - 0.045 * v : u;
}
export function spoiler(kit: Kit) {
  kit.both(() => {
    vent(kit);
    supports(kit);
    if (!kit.hero) return swept(kit);
    kit.patch(
      "carbon",
      48,
      14,
      (u, v) => aerofoil(span(u, v), v),
      (u) => stripe[Math.round(u * 48) - 34]?.[1] ?? carbon,
    );
    kit.patch("carbon", 32, 12, (u, v) => aerofoil(u, v, 1), dark);
    for (const t of [0, 1]) {
      kit.strip(
        "carbon",
        path(32, (u) => aerofoil(u, t)),
        path(32, (u) => aerofoil(u, t, 1)),
        carbon,
      );
    }
    kit.line(
      "gold",
      path(36, (u) => aerofoil(u, 0.963)),
      0.004,
      gold,
    );
    kit.line(
      "rear",
      path(14, (t) => {
        const [x, y, z] = aerofoil(t * 0.262, 1);
        return [x, y - 0.008, z - 0.004];
      }),
      0.006,
      [1, 0.002, 0.0004],
    );
    fin(kit);
  });
}
