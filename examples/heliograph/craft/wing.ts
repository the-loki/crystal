import { surface, type Vec3 } from "@crystal/geometry";
import { carbon, ease, ivory, type Kit, mix, path, silver, spline, tau } from "./kit.ts";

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
function plate(kit: Kit, outer: boolean) {
  const n = outer ? tipSlices : slices;
  function point(t: number, v: number, top: boolean) {
    const u = outer ? mix(cutStart, 1, t) : t;
    const limit = cut(u);
    return wingPoint(u, outer ? mix(limit, 1, v) : limit * v, top);
  }
  const deck = surface(n, outer ? 10 : 21, (u, v) => point(u, v, true));
  for (let i = 0; i < deck.vertices.length; i += 12) {
    deck.vertices[i + 6] = deck.vertices[i];
    deck.vertices[i + 7] = deck.vertices[i + 2];
  }
  kit.add("wing", deck, ivory);
  kit.add(
    "graphite",
    surface(n, outer ? 8 : 15, (u, v) => point(1 - u, v, false)),
    carbon,
  );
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

export function wing(kit: Kit) {
  plate(kit, false);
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
