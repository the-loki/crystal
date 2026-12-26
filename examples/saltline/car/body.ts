import { half, ink, type Kit, mix, sat, smooth, type Vec3 } from "./kit.ts";

// Longitudinal stations: depth, half width, hood/spine, shoulder crown, belt.
const sections = [
  [-2.255, 0.921, 0.816, 0.84, 0.75],
  [-2.13, 0.952, 0.856, 0.879, 0.766],
  [-1.91, 0.983, 0.816, 0.892, 0.76],
  [-1.55, 1.006, 0.788, 0.927, 0.83],
  [-1.32, 1.008, 0.774, 0.94, 0.838],
  [-1.08, 0.991, 0.755, 0.912, 0.77],
  [-0.75, 0.944, 0.725, 0.821, 0.69],
  [-0.34, 0.906, 0.68, 0.767, 0.644],
  [0.2, 0.897, 0.641, 0.72, 0.612],
  [0.634, 0.915, 0.625, 0.727, 0.618],
  [1.05, 0.954, 0.598, 0.793, 0.72],
  [1.35, 0.976, 0.554, 0.856, 0.79],
  [1.56, 0.973, 0.53, 0.829, 0.767],
  [1.85, 0.952, 0.497, 0.705, 0.613],
  [2.105, 0.907, 0.461, 0.609, 0.509],
  [2.265, 0.851, 0.435, 0.535, 0.426],
] as const;
export const rear = sections[0][0],
  front = sections[sections.length - 1][0];
export function profile(z: number, field: number) {
  let j = 1;
  while (j < sections.length - 1 && sections[j][0] < z) j++;
  const b = sections[j - 1],
    c = sections[j],
    a = sections[j - 2] ?? b,
    d = sections[j + 1] ?? c;
  const h = c[0] - b[0],
    t = sat((z - b[0]) / h);
  const delta = c[field] - b[field];
  const p = (h * (c[field] - a[field])) / (c[0] - a[0]);
  const q = (h * (d[field] - b[field])) / (d[0] - b[0]);
  return b[field] + t * (p + t * (3 * delta - 2 * p - q + t * (p + q - 2 * delta)));
}

export function depth(
  z: number,
  x: number,
  y: number,
  edge = deckY(z, sat(Math.abs(x) / profile(z, 1))),
) {
  const rounding = z > 0 ? 0.256 : 0.201;
  const end = (Math.abs(x) / 0.91) ** 3.65;
  const lower = 0.062 * smooth(0.415, 0.15, y);
  const radius = z > 0 ? 0.046 : 0.036;
  const bend = sat(1 - (edge - y) / radius);
  const roll = radius * (1 - Math.sqrt(1 - bend * bend));
  const t = sat((Math.abs(z) - 1.805) / (Math.abs(z > 0 ? front : rear) - 1.805));
  return z - Math.sign(z) * t ** 1.495 * (rounding * end + lower + roll);
}

function crown(z: number, u: number) {
  const center = profile(z, 2),
    shoulder = profile(z, 3);
  const shape = smooth(0.28, 0.82, u);
  const spine = 0.016 * (1 - smooth(0.04, 0.69, u)) + 0.018 * Math.sin(u * Math.PI) ** 2;
  const arch = 0.02 * Math.exp(-(((u - 0.685) / 0.102) ** 2)) * smooth(0.64, 1.35, z);
  return mix(center, shoulder, shape) + spine + arch;
}
function deckY(z: number, u: number) {
  const drop = sat((u - 0.823) / 0.177);
  return crown(z, u) - (crown(z, 1) - profile(z, 4)) * (1 - Math.sqrt(1 - drop * drop));
}
function topU(t: number) {
  return t <= 0.823 ? t : 0.823 + 0.177 * Math.sin(((t - 0.823) * half) / 0.177);
}
export function deck(z: number, fraction: number, offset = 0): Vec3 {
  const y = deckY(z, Math.abs(fraction)),
    x = profile(z, 1) * fraction;
  return [x, y + offset, depth(z, x, y)];
}

export function wallX(z: number, y: number) {
  const t = sat((profile(z, 4) - y) / (profile(z, 4) - 0.15));
  const door = smooth(1.05, 0.64, Math.abs(z));
  const flute = Math.exp(-(((t - 0.56 - 0.15 * z) / 0.24) ** 2));
  const intake = Math.exp(-(((z + 0.64 + 0.32 * (y - 0.5)) / 0.245) ** 2));
  const flare = Math.exp(-(((Math.abs(z) - 1.4) / 0.488) ** 2));
  const taper = 0.077 - 0.042 * flare + 0.023 * smooth(1.822, 2.245, Math.abs(z));
  return (
    profile(z, 1) -
    taper * t * t -
    0.055 * door * flute +
    (0.014 * flare - 0.065 * intake) * Math.sin(t * Math.PI) ** 2
  );
}

export function side(z: number, y: number, extra = 0): Vec3 {
  const x = wallX(z, y);
  return [x + extra, y, depth(z, x, y, profile(z, 4))];
}

function flanks(kit: Kit) {
  for (const [a, b, n] of [
    [rear, -1.805, 34],
    [-0.995, 0.995, 102],
    [1.805, front, 36],
  ]) {
    kit.painted("flank", n, 32, (u, v) => {
      const z = mix(a, b, u);
      return side(z, mix(0.155, profile(z, 4), Math.sin(v * half)));
    });
  }
  for (const z of [-1.4, 1.4]) arch(kit, z);
}

function arch(kit: Kit, axis: number) {
  const at = (u: number, r: number) =>
    [axis - r * Math.cos(u * Math.PI), 0.35 + r * Math.sin(u * Math.PI)] as const;
  kit.patch("paint", 88, 18, (u, v) => {
    const [z, h] = at(u, 0.405);
    return side(z, mix(h, profile(z, 4), v));
  });
  kit.patch("paint", 88, 6, (u, v) => {
    const [z, y] = at(u, 0.405 - 0.012 * v);
    return side(z, y, 0.006 * Math.sin(v * Math.PI));
  });
  kit.patch(
    "trim",
    88,
    3,
    (u, v) => {
      const [z, y] = at(u, 0.393);
      return [mix(wallX(z, y), 0.59, v), y, z];
    },
    ink,
  );
  kit.patch(
    "trim",
    48,
    3,
    (u, v) => {
      const [z, h] = at(u, 0.411);
      return [0.595, mix(0.142, h, v), z];
    },
    ink,
  );
  for (const f of [-1, 1]) {
    const edge = (u: number, v: number) => axis + f * (0.405 - 0.012 * u * smooth(0, 0.94, v));
    kit.patch("paint", 6, 12, (u, v) =>
      side(edge(u, v), mix(0.155, 0.35, v), 0.006 * v * Math.sin(u * Math.PI)),
    );
    kit.patch(
      "trim",
      2,
      12,
      (u, v) => {
        const y = mix(0.155, 0.35, v),
          z = edge(1, v);
        return [mix(wallX(z, y), 0.59, u), y, z];
      },
      ink,
    );
  }
}

function end(kit: Kit, z: number) {
  kit.patch("paint", 64, 32, (u, v) => {
    const [x, h] = deck(z, topU(u));
    const t = Math.sin(v * half);
    const y = mix(0.155, h, t);
    const w = wallX(z, mix(0.155, profile(z, 4), t));
    const dx = (x * w) / profile(z, 1);
    return [dx, y, depth(z, dx, y, h)];
  });
}

export function shell(kit: Kit) {
  kit.both(() => {
    kit.painted("top", 226, 64, (u, v) => {
      const t = topU(v);
      return deck(mix(rear, front, u), t);
    });
    flanks(kit);
    end(kit, rear);
    end(kit, front);
  });
  kit.block("trim", [0, 0.188, 0], [1.31, 0.14, 4.21], ink, 0.025);
  kit.block("carbon", [0, 0.135, 0], [1.6, 0.06, 1.94], [0.025, 0.028, 0.034], 0.015);
}
