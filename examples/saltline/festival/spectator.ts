import {
  box,
  type Color,
  type MeshPart,
  merge,
  sphere,
  surface,
  transform,
  tube,
  type Vec3,
} from "@crystal/geometry";
import { blue, chrome, glass, milk, seal, snow } from "../marina/model.ts";

const complexions: Vec3[] = [
  [0.534, 0.294, 0.169],
  [0.731, 0.465, 0.282],
  [0.161, 0.064, 0.035],
  [0.339, 0.143, 0.061],
];
const hair: Vec3[] = [
  [0.026, 0.013, 0.009],
  [0.125, 0.047, 0.014],
  [0.021, 0.018, 0.017],
  [0.461, 0.253, 0.075],
];
const teams: Vec3[] = [
  [0.821, 0.172, 0.034],
  [0.87, 0.854, 0.774],
  [0.143, 0.46, 0.429],
  [0.181, 0.219, 0.34],
  [0.912, 0.655, 0.083],
  [0.28, 0.061, 0.079],
  [0.096, 0.108, 0.141],
  [0.762, 0.841, 0.699],
  [0.116, 0.302, 0.574],
  [0.627, 0.392, 0.173],
  [0.924, 0.344, 0.196],
  [0.718, 0.042, 0.024],
  [0.398, 0.541, 0.109],
  [0.836, 0.774, 0.687],
  [0.012, 0.141, 0.183],
  [0.062, 0.093, 0.143],
];
export const styles = teams.length;
export const pivot: Vec3 = [0.274, 1.638, 0.179];
export const waving = (style: number) => style % 3 === 0;
const denim: Vec3 = [0.026, 0.06, 0.115];
const unit = box();
const head = sphere(1, 9, 6),
  ball = sphere(1, 6, 4),
  simple = sphere(1, 5, 3);
const pose: Vec3[] = [
  [0.244, 0.993, 0.118],
  [0.101, 1.644, 0.406],
  [0.067, 1.393, 0.398],
  [0.333, 1.916, 0.221],
  [0.065, 1.121, 0.282],
  [0.146, 0.989, 0.137],
];
const elbow: Vec3[] = [
  [0.248, 1.211, -0.038],
  [0.238, 1.322, 0.236],
  [0.226, 1.19, 0.159],
  [0.305, 1.638, 0.117],
  [0.247, 1.187, 0.03],
  [0.273, 1.185, -0.032],
];

class Figure {
  readonly parts: MeshPart[] = [];
  readonly detail: boolean;
  constructor(detail: boolean) {
    this.detail = detail;
  }
  shape(color: Color, pos: Vec3, size: Vec3, mesh = ball) {
    this.parts.push({ color, mesh, model: transform(pos, [0, 0, 0], size) });
  }
  limb(color: Color, p: Vec3[], r: number, end = r) {
    this.parts.push({ color, mesh: tube(p, (q) => r * (1 - q) + end * q, this.detail ? 7 : 4) });
  }
}

function lower(f: Figure, style: number) {
  const pants = style % 3 === 0 ? seal : style % 4 === 3 ? ([0.329, 0.223, 0.136] as const) : denim;
  for (const side of [-1, 1]) {
    const hip: Vec3 = [side * 0.087, 0.952, 0],
      knee: Vec3 = [side * 0.114, 0.516, 0.029 + side * 0.042],
      heel: Vec3 = [side * 0.145, 0.101, side * 0.067];
    f.limb(pants, [hip, knee, heel], 0.104, 0.053);
    f.shape(
      style % 2 ? milk : seal,
      [heel[0], 0.067, heel[2] + 0.061],
      [0.122, 0.132, 0.268],
      unit,
    );
    if (f.detail) f.shape(snow, [heel[0], 0.022, heel[2] + 0.066], [0.124, 0.041, 0.273], unit);
  }
}

function jersey(f: Figure, style: number) {
  const profile = [
    [0.839, 0.178, 0.123],
    [0.981, 0.191, 0.125],
    [1.13, 0.159, 0.112],
    [1.34, 0.216, 0.129],
    [1.427, 0.234, 0.093],
    [1.486, 0.097, 0.081],
  ];
  const width = style % 3 === 2 ? 0.88 : 1;
  const layers = f.detail ? 5 : 3;
  f.parts.push({
    color: teams[style],
    mesh: surface(f.detail ? 10 : 6, layers, (u, v) => {
      const [y, w, d] = profile[Math.round(v * 5)];
      const theta = u * 2 * Math.PI;
      return [Math.sin(theta) * w * width, y, Math.cos(theta) * d + 0.023 * v];
    }),
  });
  if (!f.detail) return;
  f.shape(style % 4 === 0 ? snow : seal, [0, 1.471, 0.016], [0.116, 0.035, 0.103], ball);
  const color = style % 4 < 2 ? blue : milk;
  f.shape(color, [0.078, 1.336, 0.143], [0.063, 0.067, 0.018], unit);
  if (style % 3 === 1)
    f.limb(
      color,
      [
        [0, 1.467, 0.079],
        [0, 1.274, 0.181],
        [0, 1.093, 0.147],
      ],
      0.021,
    );
  if (style % 4 === 0) f.shape(blue, [0, 1.26, -0.121], [0.265, 0.379, 0.191], ball);
}

function face(f: Figure, style: number, skin: Vec3) {
  f.limb(
    skin,
    [
      [0, 1.429, 0.01],
      [0, 1.577, 0.045],
    ],
    0.067,
  );
  f.shape(skin, [0, 1.632, 0.041], [0.099, 0.135, 0.109], f.detail ? head : simple);
  const cover = style % 4 === 1;
  f.shape(
    cover ? teams[style] : hair[(style * 5 + 2) % hair.length],
    [0, 1.702, 0.017],
    [0.106, 0.079, 0.129],
    f.detail ? ball : simple,
  );
  if (!f.detail) return;
  if (cover) f.shape(teams[style], [0, 1.689, 0.128], [0.112, 0.018, 0.112]);
  if (style % 5 === 3)
    f.shape(hair[(style * 5 + 2) % hair.length], [0, 1.541, -0.062], [0.115, 0.216, 0.076]);
  f.shape(skin, [0, 1.609, 0.141], [0.021, 0.044, 0.027], simple);
  const glasses = style % 3 === 1 || style % 5 === 2;
  const beard = style % 4 === 2;
  f.shape(
    beard ? hair[0] : [0.218, 0.067, 0.058],
    [0, 1.567, 0.129],
    beard ? [0.076, 0.042, 0.022] : [0.039, 0.007, 0.009],
    simple,
  );
  for (const s of [-1, 1]) {
    f.shape(skin, [0.097 * s, 1.623, 0.034], [0.017, 0.029, 0.021], simple);
    if (!glasses) {
      f.shape(hair[0], [s * 0.038, 1.647, 0.14], [0.017, 0.009, 0.007], simple);
      f.shape(hair[0], [s * 0.043, 1.669, 0.13], [0.023, 0.007, 0.01], simple);
      continue;
    }
    f.shape(
      style % 3 === 1 ? seal : glass,
      [s * 0.044, 1.647, 0.141],
      [0.046, 0.024, 0.015],
      simple,
    );
    f.shape(seal, [s * 0.089, 1.654, 0.098], [0.011, 0.011, 0.096], unit);
  }
  if (glasses) f.shape(chrome, [0, 1.652, 0.15], [0.03, 0.009, 0.012], unit);
}

function arms(f: Figure, style: number, skin: Vec3) {
  const gesture = Math.floor(style / 2) % 6;
  for (const side of [-1, 1]) {
    const active = side === 1 && waving(style);
    const bent = active ? pivot : elbow[gesture];
    const joint: Vec3 = [bent[0] * side, bent[1], bent[2]];
    const start: Vec3 = [side * (style % 3 === 2 ? 0.145 : 0.178), 1.397, 0.039];
    const hem: Vec3 = [
      (start[0] + joint[0]) * 0.5,
      (start[1] + joint[1]) * 0.5,
      (start[2] + joint[2]) * 0.5,
    ];
    f.limb(teams[style], [start, hem], 0.092, 0.074);
    if (f.detail) f.shape(teams[style], start, [0.082, 0.079, 0.081]);
    f.limb(skin, [hem, joint], 0.059, 0.051);
    if (f.detail) f.shape(skin, joint, [0.054, 0.056, 0.057], simple);
    if (active) continue;
    const finish = pose[gesture];
    const hand: Vec3 = [finish[0] * side, finish[1], finish[2]];
    f.limb(skin, [joint, hand], 0.056, 0.032);
    f.shape(skin, hand, [0.044, 0.071, 0.054], f.detail ? ball : simple);
  }
  if (gesture === 1 && !waving(style)) {
    f.shape(seal, [0, 1.656, 0.415], [0.186, 0.107, 0.021], unit);
    if (f.detail) f.shape(chrome, [0.064, 1.68, 0.429], [0.036, 0.031, 0.01], unit);
  }
}

export function spectator(style: number, detail: boolean) {
  const f = new Figure(detail);
  const skin = complexions[style % complexions.length];
  lower(f, style);
  jersey(f, style);
  face(f, style, skin);
  arms(f, style, skin);
  return merge(f.parts);
}

export function forearm(index: number) {
  const skin = complexions[index % complexions.length];
  const f = new Figure(true);
  f.limb(
    skin,
    [
      [0, 0, 0],
      [0, 0.286, 0.038],
    ],
    0.057,
    0.034,
  );
  f.shape(skin, [0, 0.319, 0.044], [0.052, 0.091, 0.051]);
  f.shape(milk, [0, 0.234, 0.031], [0.081, 0.043, 0.086], unit);
  return merge(f.parts);
}
