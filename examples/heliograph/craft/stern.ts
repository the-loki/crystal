import { cylinder, surface, transform, type Vec3 } from "@crystal/geometry";
import { skin } from "./body.ts";
import {
  black,
  carbon,
  ease,
  half,
  ivory,
  type Kit,
  mix,
  path,
  silver,
  titanium,
  vermilion,
} from "./kit.ts";

const spine = (t: number) => 0.168 + 0.078 * ease(0.58, 0.89, t);
const outside = (t: number) => 0.793 + 0.208 * ease(0.625, 0.926, t);

function fairing(u: number, v: number): Vec3 {
  const a = 2 * u - 1;
  const t = mix(0.479 + 0.069 * Math.abs(a), 0.961 - 0.008 * a * a, v);
  const radius = spine(t) - 0.028;
  const h = 0.133 * (1 - 0.32 * a * a) * ease(0.479, 0.582, t);
  const lift = (h + 0.022) * (1 - ease(0.74, 1, Math.abs(a))) * (1 - ease(0.97, 1, v)) - 0.007;
  return skin(a * radius, t, lift);
}

export function spinePanel(kit: Kit) {
  kit.add("ceramic", surface(30, 56, fairing), ivory);
  kit.line(
    "graphite",
    path(36, (t) => fairing(0.5, mix(0.17, 0.92, t))),
    0.018,
    carbon,
  );
  const shroud = surface(44, 12, (u, v) => {
    const a = 2 * u - 1;
    const [x, y, z] = skin(a * 1.419, 0.941 + 0.059 * v);
    const lip = ease(0.0, 0.47, v);
    return [
      x * (1 + 0.037 * lip),
      y + 0.093 * lip * (1 - 0.591 * a * a) - 0.098 * ease(0.88, 1, v),
      z - 0.113 * lip * (1 - 0.391 * a * a),
    ];
  });
  kit.add("alloy", shroud, titanium);
  kit.line(
    "alloy",
    path(36, (t) => {
      const a = (2 * t - 1) * 1.4;
      const [x, y, z] = skin(a, 1);
      return [x * 1.037, y + 0.02 * Math.cos(a) - 0.024, z - 0.111 * (1 - 0.197 * a * a)];
    }),
    0.019,
    silver,
  );
  for (let i = 0; i < 4; i++) {
    const width = 0.568 - 0.036 * i;
    const y = -0.054 - 0.059 * i;
    kit.add(
      "alloy",
      surface(
        18,
        3,
        (u, v) => {
          const x = width * (2 * u - 1);
          return [
            x,
            y + 0.083 * Math.abs(x) + 0.029 * Math.sin(v * 3.96),
            -3.922 - 0.105 * Math.sin(v * 3.61) - 0.042 * Math.abs(x),
          ];
        },
        (_, v) => (v === 0 ? carbon : titanium),
      ),
      [1, 1, 1],
    );
  }
}

function radiator(kit: Kit) {
  const profile = [
    [0, -0.014],
    [0.088, 0.034],
    [0.612, 0.096],
    [0.773, 0.108],
    [0.815, 0.104],
    [0.845, 0.075],
    [0.321, -0.019],
  ];
  for (let i = 0; i < 8; i++) {
    const t = 0.556 + i * 0.0412;
    const blade = surface(
      17,
      6,
      (u, v) => {
        const [depth, h] = profile[Math.round(v * 6)];
        const s = t + 0.042 * u + 0.041 * depth;
        const bevel = ease(0, 0.086, u) * (1 - ease(0.893, 1, u));
        const lift = (h + 0.01) * bevel - 0.01;
        return skin(mix(spine(s), outside(s), u), s, lift);
      },
      (_, v) => (v > 0.69 ? carbon : v === 0.5 ? silver : titanium),
    );
    kit.add("alloy", blade, [1, 1, 1]);
  }
  kit.line(
    "alloy",
    path(48, (u) => {
      const t = mix(0.58, 0.949, u);
      return skin(outside(t) + 0.01, t, 0.007);
    }),
    0.019,
    silver,
  );
  kit.line(
    "graphite",
    path(38, (u) => {
      const t = mix(0.547, 0.913, u);
      return skin(spine(t) - 0.004, t, 0.023);
    }),
    0.023,
    black,
  );
}

export function stern(kit: Kit) {
  radiator(kit);
  const running = (s: number): Vec3 => [
    0.071 + 0.507 * s,
    0.119 + 0.067 * s - 0.013 * Math.sin(Math.PI * s),
    -4.065 + 0.013 * s,
  ];
  kit.add(
    "graphite",
    surface(16, 3, (u, v) => {
      const [x, y, z] = running(u);
      return [x, y - 0.077 + 0.132 * v, z + 0.142 * Math.abs(2 * v - 1) ** 2];
    }),
    black,
  );
  kit.line("graphite", path(24, running), 0.071, carbon);
  for (let i = 0; i < 4; i++) {
    kit.line(
      "light",
      path(8, (t) => {
        const [x, y, z] = running(0.25 * i + 0.206 * t);
        return [x, y, z - 0.063];
      }),
      0.026,
      [1, 0.049, 0.004],
      8,
    );
  }
  kit.line(
    "ceramic",
    path(14, (t) => [0.074 + 0.486 * t, 0.015 + 0.054 * t, -4.09 + 0.023 * t]),
    0.019,
    vermilion,
  );
  for (const s of [0.08, 0.5, 0.91]) {
    const [x, y, z] = running(s);
    kit.add(
      "alloy",
      cylinder(0.013, 0.013, 0.009, 8),
      silver,
      transform([x, y + 0.049, z - 0.051], [half, 0, 0]),
    );
  }
}
