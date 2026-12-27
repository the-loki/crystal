import { randomStream } from "@crystal/core";
import { type MeshPart, merge, surface, tube, type Vec3 } from "@crystal/geometry";

const reed: Vec3 = [0.224, 0.361, 0.054];
const jade: Vec3 = [0.119, 0.288, 0.071];
const fern: Vec3 = [0.233, 0.442, 0.073];
const amber: Vec3 = [0.932, 0.242, 0.033];
const tau = Math.PI * 2;

// Each narrow blade opens laterally and bends under its own tip.
function blade(
  base: Vec3,
  a: number,
  length: number,
  lift: number,
  sag: number,
  width: number,
  tint: Vec3,
  steps = 5,
): MeshPart {
  const c = Math.cos(a),
    s = Math.sin(a);
  const mesh = surface(
    2,
    steps,
    (u, v) => {
      const shape = Math.sin(0.084 + v * 3.054);
      const reach = length * v * (0.727 + 0.273 * v);
      const side = width * ((2 * u - 1) * shape + 0.16 * Math.sin(v * 4.8));
      const rib = width * 0.33 * shape * (1 - Math.abs(2 * u - 1));
      return [
        base[0] + c * reach - s * side,
        base[1] + lift * v - sag * v * v + rib,
        base[2] + s * reach + c * side,
      ];
    },
    (u, v) => {
      const light = 0.59 + 0.58 * v + 0.079 * u;
      return [tint[0] * light, tint[1] * light, tint[2] * light, 0.43 + 0.57 * v];
    },
  );
  return { mesh };
}

function rush() {
  const stems: MeshPart[] = [];
  const random = randomStream(426);
  for (let i = 0; i < 22; i++) {
    const a = 2.4 * i + random() * 0.39;
    const radius = 0.23 * random();
    const root: Vec3 = [radius * Math.cos(a), -0.046, radius * Math.sin(a)];
    const rise = 1.04 + random() * 0.844;
    stems.push(
      blade(
        root,
        a,
        0.245 + 0.429 * random(),
        rise,
        rise * (0.08 + 0.73 * radius + 0.29 * random()),
        0.021 + 0.018 * random(),
        i % 5 ? reed : [0.521, 0.417, 0.147],
        4,
      ),
    );
  }
  for (let i = 0; i < 5; i++) {
    const a = 2.28 * i;
    const radius = 0.16 + random() * 0.24;
    const tip: Vec3 = [radius * Math.cos(a), 1.23 + 0.46 * random(), radius * Math.sin(a)];
    const seed: Vec3 = [tip[0] * 1.21, tip[1] + 0.26, tip[2] * 1.21];
    stems.push({
      mesh: tube([[tip[0] * 0.21, 0, tip[2] * 0.21], tip, seed], 0.0084, 4),
      color: [0.464, 0.416, 0.126],
    });
    stems.push({ mesh: tube([tip, seed], 0.031, 5), color: [0.281, 0.109, 0.024] });
  }
  return merge(stems);
}

function bracken(hanging: boolean) {
  const parts: MeshPart[] = [];
  const random = randomStream(hanging ? 143 : 279);
  const color = hanging ? jade : fern;
  for (let i = 0; i < 6; i++) {
    const a = hanging ? 0.341 + i * 0.531 : i * 2.39;
    const r = hanging ? 0.263 + random() * 0.571 : 0.543 + random() * 0.58;
    const height = hanging ? -0.56 : 0.81 + random() * 0.481;
    const fall = hanging ? 0.673 + random() * 0.674 : 0.531 + random() * 0.43;
    const node = (t: number): Vec3 => {
      const reach = r * t * (2 - t);
      return [Math.cos(a) * reach, height * t - fall * t * t, Math.sin(a) * reach];
    };
    parts.push({
      mesh: tube(
        Array.from({ length: 6 }, (_, i) => node(i / 5)),
        0.011,
        3,
      ),
      color,
    });
    for (let j = 0; j < 7; j++) {
      const v = (j + 2) / 9;
      const width = (0.5 + 0.5 * Math.sin(v * Math.PI)) * (hanging ? 0.197 : 0.236);
      const angle = a + (j % 2 ? -1 : 1) * (1.487 - 0.433 * v);
      parts.push(
        blade(
          node(v),
          angle,
          width,
          hanging ? -0.036 : 0.144,
          0.116,
          width * (hanging ? 0.688 : 0.373),
          color,
          3,
        ),
      );
    }
  }
  return merge(parts);
}

function flower() {
  const parts: MeshPart[] = [];
  const random = randomStream(173);
  for (let i = 0; i < 14; i++)
    parts.push(
      blade(
        [0, 0, 0],
        i * 2.39,
        0.46 + random() * 0.22,
        0.81,
        0.431 + random() * 0.37,
        0.083,
        jade,
      ),
    );
  for (let i = 0; i < 5; i++) {
    const a = i * 2.37;
    const p: Vec3 = [0.317 * Math.cos(a), 0.781 + 0.347 * random(), 0.317 * Math.sin(a)];
    parts.push({ mesh: tube([[0, 0, 0], p], 0.009, 3), color: fern });
    for (let j = 0; j < 5; j++)
      parts.push(
        blade(
          p,
          (j * tau) / 5,
          0.077,
          0.081,
          0.027,
          0.045,
          i % 2 ? amber : [0.928, 0.526, 0.084],
          3,
        ),
      );
  }
  return merge(parts);
}

function silhouette(kind: number) {
  const parts: MeshPart[] = [];
  const random = randomStream(643);
  for (let i = 0; i < 8; i++) {
    const angle = kind === 2 ? 0.27 + i * 0.39 : i * 2.41;
    const length = 0.636 + random() * 0.71;
    const root: Vec3 = [0, 0, 0];
    if (kind === 0)
      parts.push(
        blade(
          root,
          angle,
          i < 3 ? 0.22 : 0.79,
          2.19 - i * 0.144,
          0.27 + random() * 0.181,
          0.069,
          reed,
          3,
        ),
      );
    if (kind === 1)
      parts.push(blade(root, angle, length, 1.07, 0.654 + random() * 0.397, 0.174, fern, 3));
    if (kind === 2)
      parts.push(
        blade(
          root,
          angle + 0.29,
          0.726 + random() * 0.387,
          -0.599,
          0.46 + random() * 0.86,
          0.237,
          jade,
          3,
        ),
      );
    if (kind === 3) {
      if (i < 5) parts.push(blade(root, angle, 0.685, 0.814, 0.661, 0.164, jade, 3));
      else parts.push(blade([0, 0.993, 0.03], angle, 0.324, 0.139, 0.068, 0.139, amber, 2));
    }
  }
  if (kind === 3)
    parts.push({
      mesh: tube(
        [
          [0, 0, 0],
          [0, 0.996, 0.03],
        ],
        0.016,
        3,
      ),
      color: fern,
    });
  return merge(parts);
}

export function plants(fine = true) {
  if (!fine) return [0, 1, 2, 3].map(silhouette);
  return [rush(), bracken(false), bracken(true), flower()];
}
