import { type MeshData, surface, type Vec3 } from "@crystal/geometry";
import {
  black,
  carbon,
  ease,
  ivory,
  type Kit,
  mix,
  path,
  silver,
  spline,
  tau,
  titanium,
} from "./kit.ts";

export const turbine: Vec3 = [3.512, 0.14, -0.26];
// Closed perimeter of one wing, winding around the intake.
export const hinge: Vec3 = [4.84, 0.18, 0];
const edge = [
  [hinge[0], -0.056],
  [4.526, 0.51],
  [3.675, 1.195],
  [2.31, 1.924],
  [1.035, 2.704],
  [0.56, 2.405],
  [0.623, 0.46],
  [0.79, -1.96],
  [1.752, -2.904],
  [2.834, -2.872],
  [3.55, -2.58],
  [4.33, -2.249],
  [hinge[0], -2.492],
  [5.342, -2.827],
  [5.897, -3.271],
  [5.996, -3.312],
  [6.004, -3.222],
  [5.964, -2.581],
  [5.681, -1.739],
  [5.278, -0.883],
];

export function wingPoint(u: number, v: number, upper: boolean): Vec3 {
  const [x0, z0] = spline(edge, u, true);
  const [cx, cy, cz] = turbine;
  const dx = x0 - cx,
    dz = z0 - cz,
    r = Math.hypot(dx, dz);
  const t = 0.5 - 0.5 * Math.cos(Math.PI * v),
    scale = mix(1.043 / r, 1, t);
  const x = cx + dx * scale,
    z = cz + dz * scale;
  const root = 1 - ease(0.5, 2.36, x);
  const tip = Math.max(0, (x - 4.58) / 1.44) ** 1.65;
  const y = cy + 0.675 * tip + 0.072 * root;
  const h = 0.153 * (1 - t) + Math.sin(Math.PI * v) * (0.113 + 0.201 * root - 0.082 * tip);
  return [x, y + (upper ? h : -h), z];
}

// Split the radial parameter at the pin, retaining the very same stations on both skins.
const cutStart = 12 / edge.length;
const slices = edge.length * 11;
const tipSlices = slices - 132;
function cut(u: number) {
  const [x, z] = spline(edge, u, true);
  if (x <= hinge[0]) return 1;
  const dx = x - turbine[0];
  const inner = turbine[0] + (1.043 * dx) / Math.hypot(dx, z - turbine[2]);
  return Math.acos(1 - (2 * (hinge[0] - inner)) / (x - inner)) / Math.PI;
}
function mapSkin(mesh: MeshData) {
  const v = mesh.vertices;
  for (let i = 0; i < v.length; i += 12) {
    v[i + 6] = v[i];
    v[i + 7] = v[i + 2];
  }
  return mesh;
}
function plate(kit: Kit, outer: boolean) {
  const n = outer ? tipSlices : slices;
  function point(t: number, v: number, top: boolean) {
    const u = outer ? mix(cutStart, 1, t) : t;
    const limit = cut(u);
    return wingPoint(u, outer ? mix(limit, 1, v) : limit * v, top);
  }
  const deck = surface(n, outer ? 10 : 21, (u, v) => point(u, v, true));
  const keel = surface(n, outer ? 8 : 15, (u, v) => point(1 - u, v, false));
  kit.add("wing", mapSkin(deck), ivory);
  kit.add("lowerWing", mapSkin(keel), carbon);
}

function axle(t: number, v: number): Vec3 {
  const u = mix(cutStart, 1, t);
  const [, y, z] = wingPoint(u, cut(u), true);
  const radius = y - hinge[1] + 0.013;
  return [hinge[0] + radius * Math.sin(tau * v), hinge[1] + radius * Math.cos(tau * v), z];
}
export function tip(kit: Kit) {
  plate(kit, true);
  const end = (v: number) => wingPoint(0.69 + v * 0.088, 1, true);
  kit.line("graphite", path(22, end), 0.046, carbon);
  kit.line(
    "light",
    path(15, (t) => {
      const [x, y, z] = end(0.128 + 0.683 * t);
      return [x + 0.028, y + 0.028, z - 0.019];
    }),
    0.023,
    [1, 1, 1],
  );
}

// Fairings taper into the flaps and end just aft of their knife edge.
function drive(station: number) {
  const [x, y, z] = wingPoint(station, 1, true);
  const profile = [
    [0.446, 0.017, 0.064],
    [0.382, 0.081, 0.097],
    [0.272, 0.098, 0.113],
    [0.128, 0.096, 0.079],
    [0.076, 0.091, 0.061],
    [0.058, 0.085, 0.055],
    [0.044, 0.083, 0.049],
    [0.026, 0.086, 0.044],
    [-0.058, 0.073, 0.014],
    [-0.098, 0.069, 0.007],
    [-0.112, 0.054, 0.007],
    [-0.115, 0, 0.007],
  ];
  const steps = profile.length - 1;
  return surface(
    16,
    steps,
    (u, v) => {
      const [dz, r, h] = profile[Math.round(v * steps)];
      const fin = Math.sin(u * tau);
      const arch = Math.max(-0.75, Math.min(0.76, Math.cos(u * tau)));
      const width = dz > 0 ? 1.17 : 0.95;
      return [
        x + width * r * fin,
        y + 0.78 * h + r * arch * (dz > 0 ? 0.81 : 0.57),
        z + dz + 0.21 * r * fin,
      ];
    },
    (_, v) => {
      const n = Math.round(v * steps);
      if (n === 5 || n === 6) return black;
      if (n === 3 || n === 7) return titanium;
      if (n > 9) return black;
      return n < 5 ? [0.067, 0.081, 0.098] : [0.243, 0.204, 0.161];
    },
  );
}

export function wing(kit: Kit) {
  plate(kit, false);
  for (const station of [0.471, 0.536]) kit.add("alloy", drive(station), [1, 1, 1]);
  kit.add("graphite", surface(tipSlices, 28, axle), carbon);
  for (const t of [0.165, 0.489, 0.825]) {
    kit.line(
      "alloy",
      path(24, (v) => axle(t, v)),
      0.019,
      silver,
    );
  }
}
