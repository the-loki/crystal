import { cylinder, sphere, surface, torus, transform, type Vec3 } from "@crystal/geometry";
import {
  black,
  carbon,
  half,
  ivory,
  type Kit,
  mix,
  path,
  silver,
  spline,
  tau,
  titanium,
  vermilion,
} from "./kit.ts";

export const gimbal: Vec3 = [1.708, 0.026, -3.658];

const pod = [
  [0.91, 1.39, 0.135, 0.07, 0.079],
  [0.63, 1.566, 0.16, 0.403, 0.295],
  [0.11, 1.7, 0.195, 0.565, 0.435],
  [-0.875, 1.766, 0.187, 0.668, 0.588],
  [-1.97, 1.755, 0.154, 0.721, 0.689],
  [-2.845, 1.738, 0.115, 0.698, 0.713],
  [-3.513, 1.71, 0.063, 0.613, 0.63],
  [-3.699, 1.708, 0.038, 0.555, 0.559],
];

export function cowling(a: number, t: number, lift = 0): Vec3 {
  const [z, x, y, w, h] = spline(pod, t);
  return [x + (w + lift) * Math.sin(a), y + (h + lift) * Math.cos(a), z];
}

function rudder(u: number, v: number): Vec3 {
  const a = u * tau;
  const chord = mix(1.078, 0.36, v);
  const t = 1 - v ** 4;
  return [
    1.841 + v * 0.85 + Math.sin(a) * (0.041 + 0.089 * t),
    0.479 + 1.416 * v,
    mix(-2.394, -3.837, v) + Math.cos(a) * chord,
  ];
}

export function pods(kit: Kit) {
  kit.add(
    "pod",
    surface(48, 56, (u, v) => cowling(tau * u, v)),
    ivory,
  );
  kit.add("fin", surface(36, 24, rudder), ivory);
  kit.add(
    "graphite",
    surface(18, 1, (u, v) => rudder(0.5 + (v ? 1 : -1) * u * 0.5, 1)),
    carbon,
  );
  kit.add("alloy", torus(0.572, 0.041, 64, 10), silver, transform(gimbal, [half, 0, 0]));
  kit.add("graphite", sphere(0.568, 44, 22), carbon, transform(gimbal));
  const lamp = (u: number, h: number): Vec3 => {
    const [x, y, z] = rudder(u * 0.5, 1);
    return [x, y + h, z];
  };
  kit.line(
    "graphite",
    path(12, (t) => lamp(0.541 + 0.421 * t, -0.002)),
    0.034,
    carbon,
  );
  kit.line(
    "beacon",
    path(14, (t) => lamp(0.59 + 0.356 * t, 0.027)),
    0.021,
    [1, 0.084, 0.013],
  );
  trunnions(kit);
  heatShields(kit);
}

function socket(side: number) {
  // A fluted locking collar catches the light without thin raised bolt decals.
  const section = [
    [0.048, 0.668],
    [0.071, 0.688],
    [0.088, 0.7],
    [0.122, 0.694],
    [0.134, 0.688],
    [0.144, 0.678],
    [0.152, 0.65],
  ];
  const [x, y, z] = gimbal;
  const last = section.length - 1;
  return surface(
    48,
    last,
    (u, v) => {
      const [r, s] = section[Math.round(v * last)];
      const a = -tau * u * side;
      const cut = Math.max(0, Math.cos(6 * a)) ** 2 * (v > 0.22 && v < 0.74 ? 0.019 : 0);
      return [x + side * (s - cut), y + r * Math.cos(a), z + r * Math.sin(a)];
    },
    (u, v) => {
      if (v < 0.24 || (v < 0.74 && Math.cos(tau * u * 6) > 0.59)) return carbon;
      return v > 0.59 ? titanium : [0.352, 0.311, 0.263];
    },
  );
}

function trunnions(kit: Kit) {
  const [x, y, z] = gimbal;
  for (const side of [-1, 1]) {
    const head = (offset: number) => transform([x + offset * side, y, z], [0, 0, half]);
    kit.add("graphite", cylinder(0.216, 0.216, 0.178, 36), black, head(0.577));
    kit.add("alloy", torus(0.175, 0.024, 36, 8), silver, head(0.654));
    kit.add("alloy", socket(side), [1, 1, 1]);
    kit.add("alloy", cylinder(0.077, 0.077, 0.027, 8), [0.37, 0.284, 0.171], head(0.691));
    kit.add("graphite", cylinder(0.043, 0.043, 0.015, 6), black, head(0.704));
    for (const x0 of [0.164, 0.331]) {
      const r = Math.sqrt(0.568 ** 2 - x0 ** 2);
      kit.line(
        "alloy",
        path(32, (t) => [
          x + side * x0,
          y + r * Math.cos(Math.PI * t),
          z - r * Math.sin(Math.PI * t),
        ]),
        0.016,
        titanium,
      );
    }
    const a = side * half;
    for (const d of [-0.157, 0.157]) {
      kit.line(
        "alloy",
        path(12, (t) => cowling(a + d, 0.766 + 0.178 * t, 0.013)),
        0.026,
        silver,
      );
      kit.line(
        "graphite",
        path(8, (t) => cowling(a + d, 0.765 + 0.118 * t, 0.014)),
        0.041,
        carbon,
      );
    }
    kit.line(
      "ceramic",
      path(18, (t) => cowling(a, 0.659 + 0.283 * t, 0.014)),
      0.016,
      vermilion,
    );
  }
}

function heatShields(kit: Kit) {
  for (let i = 1; i < 14; i++) {
    const plate = surface(
      7,
      8,
      (u, v) => {
        const bevel = Math.min(1, u * 7, (1 - u) * 7, v * 8, (1 - v) * 8);
        const h = bevel * (0.029 + v * 0.036) - 0.012;
        return cowling(((i + 0.943 * u) * tau) / 15, 0.744 + 0.199 * v + 0.019 * u, h);
      },
      (_, v) => (v > 0.82 ? titanium : [0.109, 0.137, 0.164]),
    );
    kit.add("alloy", plate, [1, 1, 1]);
    const a = ((i + 0.49) * tau) / 15;
    kit.line(
      "graphite",
      path(5, (t) => cowling(a, 0.782 + 0.058 * t, 0.029)),
      0.011,
      black,
      5,
    );
  }
  kit.line(
    "graphite",
    path(70, (t) => cowling(tau * t, 0.751, 0.003)),
    0.024,
    black,
  );
  kit.line(
    "alloy",
    path(70, (t) => cowling(tau * t, 0.741, 0.013)),
    0.016,
    silver,
  );
}
