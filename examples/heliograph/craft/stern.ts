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

// Recessed access trunk between the two banks of heat vanes. Two short locks
// sit proud of the rails, with their ends turned into the surrounding ceramic.
function trunk(kit: Kit) {
  for (const [start, end] of [
    [0.169, 0.348],
    [0.359, 0.711],
    [0.722, 0.937],
  ]) {
    const rail = surface(
      12,
      22,
      (u, v) => {
        const span = (u - 0.5) * 0.436;
        const endCap = Math.min(1, v * 22, (1 - v) * 22);
        const lip = ease(0.08, 0.157, Math.abs(span));
        const width = 1 - ease(0.164, 0.218, Math.abs(span));
        const [x, y, z] = fairing(0.5 + span, mix(start, end, v));
        return [x, y - 0.017 + endCap * width * (0.034 + 0.036 * lip), z];
      },
      (u, v) => {
        const ridge = Math.abs(u - 0.5);
        if (v === 0 || v === 1 || ridge < 0.16) return black;
        if (ridge > 0.29 && ridge < 0.416) return titanium;
        return carbon;
      },
    );
    kit.add("alloy", rail, [1, 1, 1]);
  }
  for (const middle of [0.353, 0.716]) {
    const lock = surface(
      14,
      8,
      (u, v) => {
        const a = Math.abs(u - 0.5) * 2;
        const [x, y, z] = fairing(
          0.5 + (u - 0.5) * 0.61,
          middle + (v - 0.5) * 0.039 + 0.016 * a * a,
        );
        const bevel = Math.min(1, u * 7, (1 - u) * 7, v * 6, (1 - v) * 6);
        return [x, y - 0.018 + (0.094 - 0.035 * a * a) * bevel, z];
      },
      (u, v) => {
        if (u < 0.12 || u > 0.88 || v < 0.13 || v > 0.87) return black;
        if (Math.abs(u - 0.5) < 0.22) return vermilion;
        return titanium;
      },
    );
    kit.add("alloy", lock, [1, 1, 1]);
  }
}

export function spinePanel(kit: Kit) {
  kit.add("ceramic", surface(30, 56, fairing), ivory);
  trunk(kit);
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
    [0.183, 0.032],
    [0.508, 0.081],
    [0.627, 0.09],
    [0.682, 0.083],
    [0.732, 0.096],
    [0.793, 0.107],
    [0.824, 0.102],
    [0.852, 0.072],
    [0.601, 0.003],
    [0.321, -0.019],
  ];
  const cuts = profile.length - 1;
  for (let i = 0; i < 8; i++) {
    const t = 0.556 + i * 0.0412;
    const blade = surface(
      24,
      cuts,
      (u, v) => {
        const [depth, h] = profile[Math.round(v * cuts)];
        const scallop = ease(0.14, 0.26, u) * (1 - ease(0.71, 0.926, u));
        const s = t + 0.042 * u + 0.041 * depth - 0.009 * scallop;
        const bevel = ease(0, 0.094, u) * (1 - ease(0.912, 1, u));
        const lift = (h + 0.01) * bevel * (1 + 0.17 * scallop) - 0.01;
        return skin(mix(spine(s), outside(s), u), s, lift);
      },
      (u, v) => {
        const n = Math.round(v * cuts);
        if (n >= 8 || n === 4 || u <= 0.042 || u >= 0.958) return carbon;
        if (n === 6) return [0.326, 0.347, 0.357];
        if (u < 0.126 && (i === 2 || i === 6)) return [0.566, 0.298, 0.108];
        if (n === 1 || n === 5) return [0.112, 0.14, 0.154];
        return titanium;
      },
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
    const lens = surface(
      8,
      6,
      (u, v) => {
        const [x, y, z] = running(0.025 + 0.244 * i + 0.196 * u);
        const crown = Math.sin(Math.PI * v) * Math.min(1, u * 5, (1 - u) * 5);
        return [x, y + 0.035 * Math.cos(Math.PI * v), z - 0.055 - 0.043 * crown];
      },
      (u, v) => {
        const core = Math.sin(Math.PI * v) * Math.min(1, u * 4, (1 - u) * 4);
        return [0.39 + 0.61 * core, 0.009 + 0.074 * core ** 4, 0.003];
      },
    );
    kit.add("light", lens, [1, 1, 1]);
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
