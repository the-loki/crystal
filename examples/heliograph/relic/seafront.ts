import { lathe, surface, transform } from "@crystal/geometry";
import { tea } from "./tea.ts";
import { Frame, jade, ore, world, type Yard, yaw } from "./yard.ts";

function agave() {
  const f = new Frame();
  f.add(
    lathe(
      [
        [0, -0.021],
        [0.44, -0.021],
        [0.58, 0.09],
        [0.747, 0.751],
        [0.808, 0.779],
        [0.791, 0.94],
        [0.729, 0.95],
        [0.666, 0.833],
        [0, 0.83],
      ],
      12,
      [0.724, 0.173, 0.063, 0.9],
    ),
  );
  f.drum([0, 0.695, 0], 0.734, 0.105, jade, 0.772, 12);
  f.drum([0, 0.836, 0], 0.694, 0.045, ore, 0.72, 12);
  for (let i = 0; i < 22; i++) {
    const ring = i / 22;
    const a = i * 2.39996,
      c = Math.cos(a),
      s = Math.sin(a);
    const spread = 1.238 - ring * 0.97 + 0.187 * Math.sin(i * 3.56);
    const h = 1.16 + ring * 1.14 + 0.23 * Math.cos(1.163 * i);
    // Overlap at the crown and turn out towards the springy points.
    f.add(
      surface(
        2,
        5,
        (u, v) => {
          const half = 0.197 * (1.002 - v) ** 0.63 * (0.71 + Math.sin(3.7 * v) * 0.77);
          const rib = u * 2 - 1;
          const radius = 0.047 + spread * (0.46 * v + 0.57 * v * v);
          const z = half * rib + Math.sin(i * 2.716) * 0.239 * v * v;
          const y = 0.768 + h * v - (1 - ring) * 1.02 * v * v + Math.abs(rib) * 0.41 * half;
          return [c * radius - z * s, y, s * radius + z * c];
        },
        (u, v) => {
          const pale = 0.44 + 0.24 * ring + 0.49 * v + 0.11 * Math.cos(a * 7.3);
          const dry = (1 - ring) * v * v * v;
          const spine = Math.abs(2 * u - 1) * 0.063;
          return [
            0.108 * pale + 0.473 * dry + spine,
            0.254 * pale + 0.141 * dry + spine,
            0.123 * pale + 0.06 * dry,
            1,
          ];
        },
      ),
    );
  }
  return f.finish();
}

export const pots = [
  [625.7, 0.96],
  [651.3, 0.71],
  [653.7, 1.11],
  [664, 0.83],
  [679.7, 1.09],
  [682.2, 0.71],
  [693.91, 0.967],
  [716.45, 0.791],
  [727.1, 1.13],
  [748.69, 1.18],
  [760.34, 0.77],
  [789, 0.932],
  [803, 1.06],
  [805.81, 0.66],
  [834.7, 0.73],
  [854.7, 1.09],
  [879.32, 0.887],
].map(([x, size]) => ({ x, z: -165.31 + 0.21 * Math.sin(1.17 * x), size }));

export function seafront(yard: Yard) {
  tea(yard);
  const plants = pots.map(({ x, z, size }) =>
    transform(
      world(x, 252, z),
      [0, yaw + x * 3.31, 0],
      [size, size * (1.1 + 0.192 * Math.sin(2.28 * x)), size],
    ),
  );
  yard.add(agave(), plants, 2117);
}
