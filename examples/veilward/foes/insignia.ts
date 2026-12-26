import { multiply, transform, type Vec3 } from "@crystal/geometry";
import { bronze, Forge, gold, iron, ivory, plate, spark } from "./alloy.ts";

export const enamels = [
  [1.32, 1.107, 0.72],
  [1.314, 2.131, 4.02],
  [1.786, 0.392, 0.214],
] as const;

export function feather() {
  const f = new Forge();
  plate(
    f,
    [
      [0, 0],
      [-0.043, 0.16],
      [-0.039, 0.203],
      [0.031, 0.31],
      [0.052, 0.19],
      [0.023, 0.093],
    ],
    0.012,
    0.036,
    iron,
    bronze,
  );
  plate(
    f,
    [
      [0.001, 0.019],
      [-0.031, 0.175],
      [0.021, 0.269],
      [0.029, 0.17],
    ],
    0.018,
    0.011,
    ivory,
    gold,
  );
  plate(
    f,
    [
      [0, 0.074],
      [-0.013, 0.168],
      [0.016, 0.237],
      [0.011, 0.162],
    ],
    0.021,
    0.006,
    bronze,
  );
  plate(
    f,
    [
      [0.014, 0.205],
      [0.024, 0.261],
      [0.033, 0.206],
    ],
    0.024,
    0.009,
    spark,
  );
  return f.finish();
}

function mount(origin: Vec3, side: number, angle: number, scale: number) {
  return transform(origin, [0, 0, -side * angle], [side, scale, 1]);
}

function fitting(slot: number) {
  const brow = [],
    shield = [];
  for (const side of [1, -1]) {
    for (let i = 0; i < 6; i++) {
      // Rays over the brow, swept wings, then a split crown.
      if (slot === 0)
        brow.push(
          mount(
            [side * 0.018, 0.264, -0.066 - 0.006 * i],
            side,
            0.116 + i * 0.228,
            i % 2 ? 0.834 : 1.061,
          ),
        );
      else if (slot === 1)
        brow.push(
          mount(
            [side * 0.098, 0.236, 0.033 - 0.013 * i],
            side,
            0.761 + i * 0.241,
            1.043 - 0.089 * i,
          ),
        );
      else
        brow.push(
          mount(
            [side * (0.046 + i * 0.016), 0.261, -0.076 + 0.012 * i],
            side,
            0.193 + i * 0.163,
            1.058 - Math.abs(2 - i) * 0.149,
          ),
        );
    }
    for (let i = 0; i < 6; i++) {
      const z = 0.184 + 0.0053 * i;
      if (slot === 0) {
        const sun = i % 2 ? 0.698 : 0.841;
        shield.push(mount([side * 0.041, 0.036, z], side, 0.228 + 0.542 * i, sun));
      } else if (slot === 1) {
        shield.push(
          mount([side * 0.212, 0.196 - 0.073 * i, z], side, 0.831 + 0.224 * i, 0.973 - 0.101 * i),
        );
      } else {
        shield.push(
          mount([side * 0.239, 0.173 - 0.072 * i, z], side, 0.414 + 0.164 * i, 0.93 - 0.094 * i),
        );
      }
    }
  }
  return { brow, shield };
}
const fittings = [fitting(0), fitting(1), fitting(2)];
export function insignia(slot: number, head: Float32Array, offhand: Float32Array) {
  const { brow, shield } = fittings[slot];
  return [...brow.map((m) => multiply(head, m)), ...shield.map((m) => multiply(offhand, m))];
}
