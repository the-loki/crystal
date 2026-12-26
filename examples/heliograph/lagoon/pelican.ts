import {
  type Color,
  type MeshData,
  type MeshPart,
  merge,
  type Paint,
  sphere,
  surface,
  transform,
  tube,
  type Vec3,
} from "@crystal/geometry";
import { origin, tau } from "./parts.ts";

export const shoulder: Vec3 = [0.09, 0.066, 0.042];
export const wrist: Vec3 = [0.604, 0.028, 0];

const snow: Vec3 = [0.847, 0.824, 0.755];
const pearl: Vec3 = [0.634, 0.641, 0.608];
const plume: Vec3 = [0.019, 0.024, 0.033];
const saffron: Vec3 = [0.984, 0.368, 0.041];

// Interpolate the contours along the bird's long axis.
function profile(rings: number[][], sides: number, paint: Paint) {
  const stations = rings.length - 1;
  const rows = sides > 6 ? stations * 2 : stations;
  return surface(
    sides,
    rows,
    (u, v) => {
      const k = Math.min(stations - 1, Math.floor(v * stations));
      if (v === 0 || v === 1) {
        const [z, y] = rings[v * stations];
        return [0, y, z];
      }
      const t = v * stations - k;
      const values = rings[k].map((b, axis) => {
        const a = rings[Math.max(0, k - 1)][axis];
        const c = rings[k + 1][axis];
        const d = rings[Math.min(stations, k + 2)][axis];
        return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
      });
      const [z, y, rx, ry] = values;
      return [rx * Math.cos(u * tau), y + ry * Math.sin(u * tau), z];
    },
    paint,
  );
}

const distance = [0, 0.34, 0.72, 0.91, 0.982, 1];
const breadth = [0, 0.81, 1, 0.82, 0.46, 0];
function feather(from: Vec3, to: Vec3, width: number, color: Color, arch = 0.019) {
  const dx = to[0] - from[0],
    dz = to[2] - from[2];
  const length = Math.hypot(dx, dz);
  return surface(
    4,
    5,
    (u, v) => {
      const k = Math.round(v * 5);
      const r = breadth[k],
        t = distance[k];
      const out = width * r * Math.cos(u * tau);
      return [
        from[0] + dx * t + (dz / length) * out,
        from[1] + (to[1] - from[1]) * t + r * 0.0055 * Math.sin(u * tau) + arch * t * (1 - t) * 4,
        from[2] + dz * t - (dx / length) * out,
      ];
    },
    color,
  );
}

function head(fine: boolean): MeshPart[] {
  const skull = profile(
    [
      [-0.085, 0.131, 0, 0],
      [0.042, 0.18, 0.093, 0.073],
      [0.152, 0.233, 0.105, 0.104],
      [0.225, 0.258, 0.098, 0.108],
      [0.31, 0.255, 0.08, 0.079],
      [0.374, 0.241, 0.046, 0.04],
      [0.382, 0.24, 0, 0],
    ],
    fine ? 14 : 5,
    (_u, v, [x, y, z]) => {
      if (Math.abs(x) > 0.038 && z > 0.26 && y < 0.281 && y > 0.186) return saffron;
      return v < 0.25 ? [0.67, 0.638, 0.547] : snow;
    },
  );
  const bill = profile(
    [
      [0.205, 0.204, 0, 0],
      [0.292, 0.222, 0.059, 0.046],
      [0.421, 0.205, 0.061, 0.054],
      [0.571, 0.192, 0.043, 0.041],
      [0.677, 0.178, 0.03, 0.022],
      [0.734, 0.161, 0, 0],
    ],
    fine ? 12 : 5,
    (u, v) => {
      if (v > 0.82) return [0.78, 0.162, 0.017];
      if (u > 0.5) return [0.96, 0.278, 0.047];
      return [0.994, 0.532, 0.103];
    },
  );
  const parts: MeshPart[] = [{ mesh: skull }, { mesh: bill }];
  if (fine) {
    const globe = sphere(1, 9, 5);
    for (const s of [-1, 1]) {
      const spot = (x: number, y: number, z: number, scale: Vec3, color: Vec3) =>
        parts.push({ mesh: globe, model: transform([x * s, y, z], origin, scale), color });
      spot(0.079, 0.271, 0.296, [0.009, 0.016, 0.018], plume);
      spot(0.085, 0.271, 0.296, [0.005, 0.011, 0.012], [0.98, 0.643, 0.24]);
      spot(0.088, 0.272, 0.298, [0.004, 0.006, 0.007], plume);
      const edge: Vec3[] = [];
      const v = bill.vertices,
        step = 13 * 12;
      for (let i = step; i < v.length - step; i += step) edge.push([s * v[i], v[i + 1], v[i + 2]]);
      parts.push({ mesh: tube(edge, 0.0028, 5), color: [0.39, 0.058, 0.012] });
    }
    for (let i = -2; i <= 2; i++)
      parts.push({
        mesh: feather(
          [i * 0.021, 0.336, 0.255],
          [i * 0.026, 0.284, 0.022],
          0.022,
          [0.894, 0.809, 0.646],
        ),
      });
  }
  return parts;
}

function torso(fine: boolean) {
  const body = profile(
    [
      [-0.598, 0.026, 0, 0],
      [-0.438, 0.021, 0.102, 0.077],
      [-0.264, 0.003, 0.171, 0.132],
      [-0.058, 0.009, 0.187, 0.156],
      [0.109, 0.018, 0.168, 0.161],
      [0.222, 0.031, 0.146, 0.145],
      [0.306, 0.062, 0.114, 0.102],
      [0.347, 0.08, 0, 0],
    ],
    fine ? 16 : 6,
    (_u, _v, [, y, z]) => (z < -0.4 ? pearl : y > 0.09 ? [0.75, 0.748, 0.681] : snow),
  );
  const parts: MeshPart[] = [{ mesh: body }, ...head(fine)];
  if (fine) {
    const feet = sphere(1, 9, 5);
    for (const s of [-1, 1]) {
      parts.push({
        mesh: feet,
        model: transform([s * 0.093, -0.068, -0.383], [0.13, 0, 0], [0.041, 0.018, 0.113]),
        color: saffron,
      });
      for (let i = 0; i < 3; i++)
        parts.push({
          mesh: feather(
            [s * 0.093, -0.073, -0.409],
            [s * (0.061 + i * 0.036), -0.057, -0.52],
            0.021,
            [0.802, 0.197, 0.02],
            0.003,
          ),
        });
    }
    for (let i = -3; i <= 3; i++)
      parts.push({
        mesh: feather(
          [i * 0.032, 0.057, -0.319],
          [i * 0.041, 0.026, -0.649 + 0.012 * Math.abs(i)],
          0.034,
          i % 2 ? snow : pearl,
          0.016,
        ),
      });
  }
  return merge(parts);
}

function coverts(tip: boolean, fine: boolean) {
  const span = tip ? 0.556 : 0.654;
  return surface(
    fine ? 16 : 8,
    fine ? 7 : 4,
    (u, v) => {
      const q = 0.5 - 0.5 * Math.cos(tau * u);
      const nose = tip ? 0.202 - 0.16 * v * v : 0.105 + 0.097 * Math.sin(v * 1.65);
      const back = tip
        ? -0.177 + 0.082 * v * v
        : -0.197 - 0.038 * Math.sin(Math.PI * v) + 0.024 * v;
      const thick = (tip ? 0.026 : 0.042) * (1 - 0.44 * v);
      const y =
        (tip ? 0.022 * v * v : 0.028 * v) +
        0.046 * q * (1 - q) +
        thick * Math.sin(tau * u) * (0.42 + 0.71 * q);
      return [span * v - (tip ? 0.035 : 0.021), y, back + (nose - back) * q];
    },
    (u, v) => {
      const q = 0.5 - 0.5 * Math.cos(tau * u);
      if ((tip && q < 0.49) || (tip && v > 0.728) || (!tip && q < 0.26 && v > 0.45)) return plume;
      return q < 0.53 ? pearl : snow;
    },
  );
}

function halfWing(tip: boolean, fine: boolean) {
  const parts: MeshPart[] = [{ mesh: coverts(tip, fine) }];
  if (tip) {
    const fingers = [
      [0.458, -0.254],
      [0.531, -0.229],
      [0.601, -0.188],
      [0.667, -0.135],
      [0.714, -0.062],
      [0.741, 0.013],
      [0.704, 0.081],
      [0.63, 0.134],
    ];
    for (const [i, [x, z]] of fingers.entries()) {
      if (!fine) continue;
      const left = 0.185 + i * 0.032;
      parts.push({
        mesh: feather(
          [left, 0.004, -0.044 + i * 0.021],
          [x, 0.008 + 0.008 * i, z],
          0.051,
          i % 2 ? plume : [0.033, 0.038, 0.047],
          0.012,
        ),
      });
    }
    if (!fine) {
      parts.push({
        mesh: surface(
          6,
          3,
          (u, v) => [
            0.293 + 0.448 * v,
            0.043 * v + 0.013 * Math.sin(tau * u) * (1 - v ** 4),
            -0.055 + 0.079 * v - Math.cos(tau * u) * 0.177 * (1 - v ** 2),
          ],
          plume,
        ),
      });
    }
  }
  if (fine)
    for (let i = 0; i < (tip ? 7 : 11); i++) {
      const x = 0.026 + 0.055 * i;
      const back = tip ? -0.219 + (0.052 * i) / 7 : -0.233 - 0.048 * Math.sin(i * 0.32);
      const color: Color =
        tip || i > 5 ? (i % 2 ? plume : [0.03, 0.038, 0.048]) : i % 2 ? pearl : snow;
      parts.push({
        mesh: feather([x, 0.014, 0.013], [x + 0.038, 0.004 + 0.019 * x, back], 0.041, color, 0.009),
      });
    }
  const wing = merge(parts);
  const mirror = merge([{ mesh: wing, model: transform(origin, origin, [-1, 1, 1]) }]);
  return [mirror, wing];
}

export function pelican(fine: boolean): MeshData[] {
  return [torso(fine), ...halfWing(false, fine), ...halfWing(true, fine)];
}
