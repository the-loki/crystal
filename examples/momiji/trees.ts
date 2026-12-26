import { randomStream } from "@crystal/engine";
import { type MeshPart, merge, tube } from "@crystal/geometry";
import { type MeshData, type Model, tau, type Vec3, white, zero } from "./model.ts";

type Random = () => number;
export const mapleColors: Vec3[] = [
  [0.84, 0.042, 0.008],
  [0.96, 0.109, 0.012],
  [1.19, 0.314, 0.017],
  [0.61, 0.015, 0.009],
  [1.26, 0.491, 0.038],
  [0.56, 0.047, 0.013],
];
const bark: Vec3 = [0.098, 0.039, 0.021];

class Leaves {
  #data: number[] = [];
  #indices: number[] = [];
  patch(center: Vec3, angle: number, w: number, h: number, lean: number, shade: number) {
    const [x, y, z] = center;
    const c = Math.cos(angle),
      s = Math.sin(angle);
    const start = this.#data.length / 12;
    const add = (u: number, v: number, f: number, light: number) => {
      const a = u * w,
        b = v * h;
      const vY = lean + b * 0.4;
      const scale = 1 / Math.hypot(1, vY);
      const k = shade * light;
      this.#data.push(
        x + c * a - s * b,
        y + b * lean + f * h,
        z + s * a + c * b,
        s * vY * scale,
        scale,
        -c * vY * scale,
        u * 0.5 + 0.5,
        v * 0.5 + 0.5,
        k,
        k,
        k,
        Math.min(1, shade),
      );
    };
    add(-1, 0, 0.12, 0.83);
    add(0.1, 1, -0.12, 1.08);
    add(1, 0.06, 0.2, 0.91);
    add(0, -1, -0.45, 1);
    this.#indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
  build(): MeshData {
    return { vertices: new Float32Array(this.#data), indices: new Uint32Array(this.#indices) };
  }
}

function spray(seed: number, detail: number) {
  const random = randomStream(seed);
  const leaves = new Leaves();
  for (let i = 0; i < detail; i++) {
    const a = tau * random(),
      r = Math.sqrt(random());
    const y = (1 - r * r) * 0.34 + random() * 0.46 - 0.28;
    const size = (0.67 + random() * 0.68) * (detail > 85 ? 0.164 : 0.35);
    const light = 0.45 + 0.55 * y + random() * 0.68;
    leaves.patch(
      [r * Math.cos(a), y, r * Math.sin(a)],
      random() * tau,
      size,
      size * (0.88 + random() * 0.34),
      random() * 1.6 - 0.85,
      light,
    );
  }
  return leaves.build();
}
function mapleTree(seed: number) {
  const random = randomStream(seed);
  const parts: MeshPart[] = [];
  const leaves: { at: Vec3; size: Vec3; angle: number; tone: number }[] = [];
  const stick = (path: Vec3[], r: number) =>
    parts.push({ mesh: tube(path, (t) => r * (1 - 0.86 * t), 6) });
  stick(
    [
      [0, -0.31, 0],
      [-0.11, 0.61, 0.06],
      [0.02, 1.24, 0],
      [-0.26, 2.21, -0.16],
      [0.02, 2.91, -0.38],
      [0.21, 3.86, -0.48],
    ],
    0.169,
  );
  for (let i = 0; i < 13; i++) {
    const t = i / 13;
    const a = i * 2.3999 + random() * 0.42;
    const rise = 1 + t * 2.32;
    const arm = (1.74 + 0.68 * random()) * (1 - t * 0.53);
    const axis = (angle: number, r: number, y: number): Vec3 => [
      Math.cos(angle) * r,
      y,
      Math.sin(angle) * r - 0.24 * t,
    ];
    const start: Vec3 = [-0.12, rise - 0.2, -0.15 * t];
    const joint = axis(a + 0.07, arm * 0.49, rise + 0.41);
    const end = axis(a, arm, rise + 0.832);
    stick(
      [start, axis(a - 0.17, 0.41, rise + 0.21), joint, axis(a, arm * 0.77, rise + 0.53), end],
      0.079 - 0.031 * t,
    );
    for (let j = -1; j <= 1; j++) {
      const angle = a + j * (0.36 + random() * 0.21);
      const tip = axis(angle, arm * (j ? 0.85 : 1.07), rise + 0.95 + random() * 0.4);
      stick([j ? joint : end, axis(angle + 0.118, arm * 0.762, rise + 0.806), tip], 0.031);
      leaves.push({
        at: tip,
        size: [0.512 + random() * 0.461, 0.703 + random() * 0.292, 0.553 + random() * 0.405],
        angle,
        tone: random() * 0.48 + 0.773,
      });
    }
  }
  return { trunk: merge(parts), leaves };
}

function pineShape() {
  const leaves = new Leaves();
  const random = randomStream(20);
  for (let i = 0; i < 113; i++) {
    const t = i / 113;
    const a = i * 2.39998 + random() * 0.71;
    const r = (1 - t * 0.95) * (0.38 + random() * 0.24);
    const y = t * 4.12 + 0.88;
    leaves.patch(
      [Math.sin(a) * r, y, Math.cos(a) * r],
      -a,
      0.37 * (1 - t * 0.8),
      r * 1.14,
      -0.68 - random() * 0.55,
      0.53 + t * 0.43 + random() * 0.6,
    );
  }
  return leaves.build();
}
const crowns = [spray(62, 133), spray(93, 102)];
const fronds = spray(32, 21);
const maples = [mapleTree(719), mapleTree(6728)];
export const cedar = pineShape();

export function redMaple(m: Model, random: Random, at: Vec3, size: number, color: Vec3) {
  const tree = m.group(at, random() * tau, size);
  const { trunk, leaves } = maples[Math.floor(random() * 2)];
  tree.place(trunk, zero, 1, bark, "wood");
  for (const { at, size, angle, tone } of leaves) {
    const leaf: Vec3 = [color[0] * tone, color[1] * tone * tone, color[2] * tone];
    tree.place(crowns[Number(random() > 0.52)], at, size, leaf, "foliage", [
      random() * 0.2,
      angle,
      random() * 0.17,
    ]);
  }
}
export function shrubs(m: Model, random: Random, point: Vec3, s: number, color: Vec3 = white) {
  m.place(fronds, point, [s, s * 1.12, s * 0.85], color, "foliage", [0, random() * tau, 0]);
}
