import { cylinder, surface } from "@crystal/geometry";
import {
  carbon,
  chalk,
  ivory,
  ochre,
  type Parts,
  path,
  steel,
  tau,
  tide,
  vermilion,
  white,
} from "./parts.ts";

const bolt = cylinder(0.014, 0.013, 0.017, 6);

function plates(kit: Parts, side: number) {
  // The starboard plate reads from bow to stern. Port reads the other way.
  const s = side;
  const y = 1.268;
  const z = 0.326;
  kit.block([s * 1.136, y, z], [0.024, 0.287, 1.022], ivory);
  kit.block([s * 1.148, y, z], [0.012, 0.26, 0.99], carbon);
  const stroke = (x: number, h: number, w: number, t: number) => {
    kit.block([s * 1.154, y + h, z - s * x], [0.011, t, w], chalk);
  };
  const upright = (x: number) => stroke(x, 0, 0.032, 0.178);
  const bar = (x: number, h: number) => stroke(x, h, 0.117, 0.032);
  upright(-0.358);
  bar(-0.287, -0.073);
  stroke(-0.15, 0, 0.078, 0.028);
  upright(-0.032);
  upright(0.101);
  bar(0.035, 0.073);
  bar(0.035, -0.073);
  upright(0.338);
  for (const h of [-0.073, 0, 0.073]) bar(0.265, h);
  for (const dz of [-0.448, 0.448])
    for (const dy of [-0.085, 0.085])
      kit.add("alloy", bolt, steel, [s * 1.156, y + dy, z + dz], [0, 0, tau / 4]);
}

function rescue(kit: Parts) {
  const x = 0.346,
    y = 1.181,
    z = -2.827;
  const ring = surface(
    56,
    9,
    (u, v) => {
      const a = u * tau,
        b = tau * v;
      const r = 0.221 + 0.052 * Math.cos(b);
      return [r * Math.cos(a), r * Math.sin(a), 0.052 * Math.sin(b)];
    },
    (u) => (Math.cos(4 * tau * u) < -0.65 ? chalk : vermilion),
  );
  kit.add("enamel", ring, white, [x, y, z]);
  for (const a of [-1, 1]) {
    kit.block([x + a * 0.15, y - 0.162, z + 0.059], [0.041, 0.088, 0.107], carbon);
    kit.line(
      [
        [x + a * 0.155, y - 0.175, z + 0.052],
        [x + a * 0.17, y - 0.177, z - 0.063],
        [x + a * 0.163, y - 0.126, z - 0.064],
      ],
      0.012,
      steel,
    );
  }
  kit.line(
    path(52, (t) => {
      const a = t * tau;
      const radius = 0.274 + 0.051 * Math.cos(2 * a) ** 2;
      return [x + radius * Math.cos(a), y + radius * Math.sin(a), z + 0.003];
    }),
    0.009,
    ivory,
    "enamel",
  );
  const at = 0.735;
  kit.block([-at, 1.19, -2.774], [0.342, 0.31, 0.062], carbon);
  kit.block([-at, 1.19, -2.816], [0.275, 0.234, 0.032], ivory);
  for (let j = 0; j < 4; j++)
    kit.block([-at, 1.119 + j * 0.048, -2.844], [0.209, 0.018, 0.061], steel);
}

function rigging(kit: Parts) {
  const rope = path(112, (t) => {
    const a = t * tau * 4;
    const radius = 0.146 - 0.091 * t;
    return [
      0.379 - Math.sin(a) * radius,
      0.899 + 0.002 * Math.sin(6 * a),
      3.508 + Math.cos(a) * radius,
    ];
  });
  rope.unshift(
    [0.734, 0.99, 3.297],
    [0.721, 0.982, 3.362],
    [0.664, 0.965, 3.367],
    [0.602, 0.952, 3.41],
    [0.544, 0.943, 3.493],
    [0.508, 0.922, 3.571],
    [0.473, 0.904, 3.628],
    [0.421, 0.9, 3.654],
  );
  kit.line(rope, 0.0104, [0.701, 0.54, 0.28], "enamel", 8);
  for (let j = 0; j < 7; j++) {
    const a = (tau * j) / 7;
    kit.add("alloy", bolt, ivory, [Math.sin(a) * 0.511, 0.965, 2 + Math.cos(a) * 0.511]);
  }
  for (const s of [-1, 1]) {
    for (const z of [-3.43, -1.97, -0.529, 0.913, 2.353, 3.332]) {
      kit.block([s * 1.515, 0.647, z], [0.014, 0.226, 0.015], steel);
      for (const y of [0.587, 0.702])
        kit.add("alloy", bolt, steel, [s * 1.52, y, z + 0.037], [0, 0, tau / 4]);
    }
    kit.block([s * 1.515, 0.697, -0.081], [0.02, 0.061, 7.343], tide);
    kit.block([s * 1.511, 0.559, 2.824], [0.034, 0.114, 0.825], ochre);
    for (const z of [-2.445, -1.62, -1.267, -0.342]) {
      kit.block([s * 1.134, 1.253, z], [0.024, 0.258, 0.018], carbon);
      kit.add("alloy", bolt, steel, [s * 1.14, 1.344, z + 0.032], [0, 0, tau / 4]);
    }
    kit.block([s * 1.143, 1.227, -2.044], [0.037, 0.24, 0.712], steel);
    kit.block([s * 1.163, 1.228, -2.044], [0.023, 0.191, 0.65], ivory);
    for (const k of [-1, 1])
      kit.block([s * 1.175, 1.226, -2.044 + k * 0.252], [0.02, 0.111, 0.062], ochre);
    plates(kit, s);
  }
}

export function fittings(kit: Parts) {
  rescue(kit);
  rigging(kit);
}
