import { cylinder, lathe, surface, torus, transform, type Vec3 } from "@crystal/geometry";
import { bearing } from "./bearing.ts";
import { black, carbon, half, type Kit, mix, path, silver, tau, titanium } from "./kit.ts";

function radial(a: number, r: number, s: number): Vec3 {
  return [r * Math.sin(a), r * Math.cos(a), -s];
}
const axle = (z = 0) => transform([0, 0, -z], [-half, 0, 0]);

// The overlapping shingles run over a continuous dark liner.
const shingle = [
  [0.328, 0.521],
  [0.369, 0.559],
  [0.476, 0.574],
  [0.488, 0.562],
  [0.561, 0.55],
  [0.636, 0.539],
  [0.817, 0.51],
  [0.957, 0.481],
  [1.035, 0.461],
  [1.092, 0.426],
  [1.075, 0.394],
];
function leaf(u: number, v: number, i: number): Vec3 {
  const [s, r] = shingle[Math.round(v * (shingle.length - 1))];
  const edge = Math.abs(u - 0.5) * 2;
  const knee = Math.max(0, s - 0.817) / 0.275;
  const inset = Math.max(0, 1 - edge * 3.4);
  const rib = 0.021 * inset * Math.max(0, Math.min(1, (s - 0.55) * 11, (1.035 - s) * 13));
  return radial(
    ((i + (u - 0.5) * 0.968) * tau) / 14,
    r - 0.015 * edge ** 4 + rib,
    s + 0.036 * knee * (1 - edge),
  );
}

function shroud(kit: Kit) {
  for (let i = 0; i < 14; i++) {
    const tile = surface(
      12,
      shingle.length - 1,
      (u, v) => leaf(u, v, i),
      (u, v) => {
        if (v > 0.95) return carbon;
        if (v > 0.88 || u === 0) return [0.324, 0.304, 0.266];
        if (v > 0.752) return [0.115, 0.151, 0.197];
        if (v < 0.238) return silver;
        return i % 2 === 0 ? titanium : [0.206, 0.228, 0.243];
      },
    );
    const v = tile.vertices;
    for (let j = 0; j < v.length; j += 12) {
      v[j + 6] = (v[j + 6] - 0.5) * 0.232;
      v[j + 7] = Math.min(0.789, -v[j + 2] - 0.328);
    }
    kit.add("petal", tile, [1, 1, 1]);
  }
}

// Short staggered flame tubes leave a dark interval between the hot jets.
// The inner row is recessed so the nozzle reads as a cavity even at full thrust.
function injectors(kit: Kit) {
  for (let i = 0; i < 9; i++) {
    const port = surface(
      8,
      6,
      (u, v) => {
        const phase = ((i + 0.61 * u + 0.215 * v) * tau) / 9;
        const width = Math.sin(Math.PI * v);
        const cap = Math.min(1, 5 * u, 5 * (1 - u));
        return radial(phase, 0.347 - 0.086 * v, 0.882 + 0.082 * width * cap);
      },
      (u, v) => {
        const surge = Math.sin(Math.PI * v) ** 4 * Math.min(1, 4 * u, 4 * (1 - u));
        return [0.004 + 0.047 * surge, 0.014 + 0.342 * surge, 0.022 + 0.723 * surge];
      },
    );
    kit.add("core", port, [1, 1, 1]);
    const igniter = surface(
      6,
      4,
      (u, v) => {
        const phase = ((i + 0.804 * u - 0.31 * v + 0.426) * tau) / 9;
        return radial(phase, 0.23 - 0.105 * v, 0.766 + 0.049 * Math.sin(Math.PI * v));
      },
      (u, v) => {
        const hot = Math.sin(Math.PI * v) ** 4 * Math.min(1, 4 * u, 4 * (1 - u));
        return [0.014 + 0.275 * hot, 0.04 + 0.523 * hot, 0.058 + 0.661 * hot];
      },
    );
    kit.add("core", igniter, [1, 1, 1]);
  }
}

function burner(kit: Kit) {
  const shell = lathe(
    [
      [0.516, 0.27],
      [0.531, 0.354],
      [0.499, 0.586],
      [0.421, 0.973],
      [0.389, 1.113],
      [0.369, 1.112],
      [0.354, 1.087],
      [0.327, 0.641],
    ],
    64,
  );
  kit.add("graphite", shell, carbon, axle());
  kit.add("alloy", torus(0.531, 0.027, 64, 8), silver, axle(0.282));
  kit.add("alloy", torus(0.374, 0.014, 64, 8), titanium, axle(1.106));
  kit.add("graphite", cylinder(0.343, 0.343, 0.086, 48), black, axle(0.635));
  injectors(kit);
  kit.add(
    "alloy",
    lathe(
      [
        [0.146, 0.651],
        [0.139, 0.741],
        [0.103, 0.821],
        [0.035, 0.905],
        [0.006, 0.911],
      ],
      36,
    ),
    [0.311, 0.203, 0.116],
    axle(),
  );
  kit.add("core", cylinder(0.045, 0.038, 0.051, 24), [0.347, 0.093, 0.046], axle(0.892));
  for (let i = 0; i < 18; i++) {
    kit.add(
      "alloy",
      surface(4, 3, (u, v) => {
        const a = ((i + 0.729 * v + 0.31 * u) * tau) / 18;
        return radial(a, mix(0.125, 0.333, 1 - u), 0.796 - 0.086 * v - 0.056 * u);
      }),
      i % 3 ? titanium : silver,
    );
    kit.line(
      "alloy",
      path(4, (t) => radial((i * tau) / 18, 0.329 + 0.019 * t, 0.864 + 0.151 * t)),
      0.012,
      [0.372, 0.28, 0.183],
      5,
    );
  }
}

export function nozzle(kit: Kit) {
  bearing(kit);
  burner(kit);
  shroud(kit);
}
