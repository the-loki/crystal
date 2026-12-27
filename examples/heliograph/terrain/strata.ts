import { type MeshData, surface, type Vec3 } from "@crystal/geometry";

const tau = Math.PI * 2;
const { cos, sin, abs, pow } = Math;
function smooth(x: number) {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
}
function square(x: number) {
  return Math.sign(x) * pow(abs(x), 0.61);
}

// The two tangents at the cut come from opposite sides of a fluted face.
function stitch(mesh: MeshData, sides: number) {
  const v = mesh.vertices;
  for (let i = 0; i < v.length; i += (sides + 1) * 12) {
    const j = i + sides * 12;
    for (let k = 3; k <= 5; k++) v[i + k] += v[j + k];
    const norm = Math.hypot(v[i + 3], v[i + 4], v[i + 5]);
    for (let k = 3; k <= 5; k++) v[i + k] /= norm;
    v.copyWithin(j, i, i + 6);
  }
  return mesh;
}

export function shale() {
  const sides = 18;
  return stitch(
    surface(sides, 9, (u, v) => {
      const a = u * tau;
      const r = (1 + 0.08 * cos(7 * a) + 0.095 * cos(3 * a + v)) * (1 - smooth((v - 0.56) / 0.44));
      const x = square(cos(a)) * r;
      const z = -square(sin(a)) * r;
      return [x + 0.2 * v, 1 - (1 - v) ** 1.53 + 0.14 * x + 0.028 * sin(a * 7) * r, z];
    }),
    sides,
  );
}

export function fin(seed: number, small = false) {
  const sides = small ? 32 : 86,
    levels = small ? 18 : 72;
  function cut(u: number, v: number): Vec3 {
    const a = u * tau,
      h = Math.min(1, v / 0.92);
    const seam = a + 0.11 * h * sin(seed) + 0.018 * sin(9 * h + seed);
    const channel = abs(sin(6 * seam + seed + sin(3 * seam) * 0.67));
    const crack = pow(1 - channel, 3.2);
    const lobes =
      0.074 * sin(7 * seam + seed) + 0.107 * sin(3 * a - seed) + 0.018 * sin(15 * a + 11 * h);
    const strata = h * 58 + 2.1 * sin(3 * h + seed) + 0.43 * sin(5 * a);
    const lip = 0.013 * sin(strata) + 0.009 * sin(strata * 1.9 + seed);
    const talus = 0.37 * (1 - smooth((h - 0.08) / 0.36));
    const shelf =
      0.12 * (1 - smooth((h - 0.59 - 0.16 * cos(seed)) / 0.061)) +
      0.045 * smooth((h - 0.83) / 0.047);
    const cap = 1 - smooth((v - 0.864) / 0.136);
    const r = cap * (0.79 - 0.16 * h + talus + shelf + lobes + lip - 0.17 * crack);
    const top = (v - 0.079 * smooth((v - 0.87) / 0.13)) / 0.921;
    const wear = -0.051 * r * crack + 0.069 * cap * cos(a - seed) + 0.014 * cap * sin(9 * a + seed);
    const y = top + wear * Math.min(1, top * 5, (1 - top) * 8);
    return [
      square(cos(a)) * r + 0.107 * h * cos(seed),
      y,
      -square(sin(a)) * r + 0.093 * h * sin(seed),
    ];
  }
  const data = surface(sides, levels, cut);
  return stitch(data, sides);
}

// A wind-cut lintel. Raise the underside independently of the broken top
// so the channel opens all the way through the stack.
export function bridgeLimits(x: number) {
  const u = x / 220;
  const vault = pow(Math.max(0, 1 - (u + 0.033) ** 2), 0.61);
  const low = 21 + 147 * vault - 21 * u + 8 * sin(11 * u - 0.7) + 3 * sin(26 * u + 1.4);
  const high =
    241 + 39 * u + 31 * u * u + 15 * sin(4 * u + 0.42) + 8 * sin(13 * u) + 4 * sin(27 * u);
  return { low, high, depth: 49 + 31 * u * u + 9 * cos(8 * u - 0.1) + 5 * cos(19 * u) };
}
export function archStone() {
  const sides = 66;
  return stitch(
    surface(sides, 108, (u, v) => {
      const a = tau * u,
        x = (v - 0.5) * 440;
      const { low, high, depth } = bridgeLimits(x);
      const y = (high + low + (high - low) * square(cos(a))) / 2;
      const ledge =
        3.5 * sin(y * 0.19 + v * 6) + 2.4 * sin(y * 0.39 + v * 9) + 1.6 * sin(a * 9 + v * 58);
      const shear = 6 * sin(v * 38 + y * 0.018) + 2.9 * sin(v * 113);
      return [
        x,
        y + 2.6 * cos(5 * a - 11 * v),
        square(sin(a)) * (depth + ledge + shear) - 9 * sin(4 * v),
      ];
    }),
    sides,
  );
}
