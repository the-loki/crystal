import { cylinder, lathe, surface, torus, transform, type Vec3 } from "@crystal/geometry";
import { black, carbon, frost, half, type Kit, mix, path, silver, tau, titanium } from "./kit.ts";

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
  [0.817, 0.51],
  [1.035, 0.461],
  [1.092, 0.426],
  [1.075, 0.394],
];
function leaf(u: number, v: number, i: number): Vec3 {
  const [s, r] = shingle[Math.round(v * (shingle.length - 1))];
  const edge = Math.abs(u - 0.5) * 2;
  const knee = Math.max(0, v - 0.58) * 2.38;
  return radial(
    ((i + (u - 0.5) * 0.968) * tau) / 14,
    r - 0.015 * edge ** 4,
    s + 0.036 * knee * (1 - edge),
  );
}

function shroud(kit: Kit) {
  for (let i = 0; i < 14; i++) {
    const tile = surface(
      8,
      7,
      (u, v) => leaf(u, v, i),
      (u, v) => {
        if (v > 0.86) return carbon;
        if (v > 0.808 || u === 0) return [0.356, 0.329, 0.273];
        if (v > 0.657) return [0.121, 0.158, 0.195];
        if (v < 0.214) return silver;
        return i % 2 === 0 ? titanium : [0.236, 0.248, 0.254];
      },
    );
    kit.add("petal", tile, [1, 1, 1]);
    const a = (tau * i) / 14;
    const bolt = radial(a, 0.574, 0.417);
    kit.add("graphite", cylinder(0.02, 0.02, 0.018, 8), black, transform(bolt, [0, 0, -a]));
    kit.line(
      "alloy",
      path(5, (t) => radial(a, 0.516 - 0.06 * t, 0.795 + 0.228 * t)),
      0.009,
      silver,
      5,
    );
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
  kit.add("core", torus(0.303, 0.032, 64, 9), frost, axle(0.938));
  kit.add("core", torus(0.178, 0.022, 48, 8), [0.38, 0.878, 1], axle(0.738));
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
  kit.add("core", torus(0.041, 0.008, 32, 6), [1, 0.462, 0.119], axle(0.894));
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
  burner(kit);
  shroud(kit);
}
