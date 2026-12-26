import { surface, type Vec3 } from "@crystal/geometry";
import { black, carbon, ivory, type Kit, mix, path, spline, tau, titanium } from "./kit.ts";

// Nose to stern. Each station gives Z, beam, chine height and upper/lower radii.
const loft = [
  [4.8, 0.192, -0.116, 0.082, 0.071],
  [4.76, 0.372, -0.091, 0.149, 0.117],
  [4.45, 0.715, -0.038, 0.338, 0.328],
  [3.73, 0.968, 0.04, 0.497, 0.532],
  [2.85, 1.091, 0.09, 0.664, 0.709],
  [1.86, 1.205, 0.105, 0.846, 0.841],
  [0.89, 1.335, 0.107, 0.922, 0.887],
  [-0.16, 1.419, 0.082, 0.897, 0.854],
  [-1.17, 1.41, 0.06, 0.812, 0.773],
  [-2.34, 1.249, 0.018, 0.728, 0.667],
  [-3.12, 1.048, -0.017, 0.654, 0.533],
  [-3.64, 0.847, -0.041, 0.557, 0.421],
  [-3.948, 0.701, -0.056, 0.431, 0.328],
  [-4.008, 0.671, -0.052, 0.369, 0.238],
];

export function skin(angle: number, t: number, lift = 0): Vec3 {
  const [z, r, y, high, low] = spline(loft, t);
  const co = Math.cos(angle),
    sn = Math.sin(angle);
  const ext = 1 + 0.168 * sn * sn * co * co * 4;
  return [
    sn * (r * ext + lift) * (1 - 0.131 * co),
    y + co * ((co > 0 ? high : low) * ext + lift),
    z,
  ];
}

export function body(kit: Kit) {
  const arc = 1.49;
  for (const end of [0, 1]) {
    const cap = surface(98, 4, (u, v) => {
      const angle =
        u * 98 < 54 ? mix(-arc, arc, (u * 98) / 54) : mix(arc, tau - arc, (u * 98 - 54) / 44);
      const [x, y, z] = skin(angle, end);
      const radius = end ? 1 - v : v;
      return [
        x * radius,
        y * radius - 0.091 * (1 - radius),
        z + (1 - radius) * (end ? 0.097 : 0.017),
      ];
    });
    kit.add("graphite", cap, black);
  }
  kit.add(
    "hull",
    surface(54, 92, (u, v) => skin((2 * u - 1) * arc, v)),
    ivory,
  );
  kit.add(
    "belly",
    surface(44, 92, (u, v) => skin(mix(arc, tau - arc, u), v)),
    carbon,
  );
  for (const sign of [-1, 1]) {
    kit.line(
      "alloy",
      path(92, (t) => skin(sign * arc, t)),
      0.018,
      titanium,
    );
  }
}

export function mountLens(kit: Kit) {
  function lip(a: number, r: number, h: number) {
    return skin(Math.PI + (3.303 * r * Math.cos(a)) / 4.57, 0.211 + (r * Math.sin(a)) / 9.8, h);
  }
  kit.add(
    "alloy",
    surface(64, 8, (u, v) =>
      lip(tau * u, 0.418 + 0.024 * Math.cos(tau * v), 0.011 + 0.024 * Math.sin(tau * v)),
    ),
    titanium,
  );
  for (let i = 0; i < 12; i++) {
    const start = lip((i * tau) / 12, 0.418, 0.029);
    const end = lip((i * tau) / 12, 0.418, 0.041);
    kit.line("graphite", [start, end], 0.012, carbon, 6);
  }
}

export function sockets(kit: Kit) {
  for (const center of [0.493, 0.689]) {
    for (const sign of [-1, 1]) {
      const a = (0.203 + sign * 0.037) * 3.303;
      kit.line(
        "alloy",
        path(24, (t) => skin(Math.PI - a, center + mix(-0.082, 0.082, t), 0.012)),
        0.013,
        titanium,
      );
    }
    for (const lock of [0.029, -0.026]) {
      const [v0, v1] = [0.203 + lock, 0.203 + lock * 0.86];
      kit.line(
        "ceramic",
        path(11, (t) =>
          skin(Math.PI - 3.303 * mix(v0, v1, t), center + mix(-0.071, -0.047, t), 0.011),
        ),
        0.025,
        ivory,
      );
    }
  }
}
