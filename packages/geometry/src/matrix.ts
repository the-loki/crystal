import type { Quat, Vec3 } from "./types.ts";
import { finite } from "./validate.ts";

/** XYZ Euler angles in radians or a nonzero XYZW quaternion, normalized. */
export function quaternion(rotation: Vec3 | Quat): Quat {
  if (rotation.length === 4) {
    const length = Math.hypot(...rotation);
    if (!length || !Number.isFinite(length)) throw new RangeError("Invalid quaternion");
    const [x, y, z, w] = rotation;
    return [x / length, y / length, z / length, w / length];
  }
  finite(rotation, 3, "rotation");
  const [x, y, z] = rotation;
  const sx = Math.sin(x / 2),
    cx = Math.cos(x / 2);
  const sy = Math.sin(y / 2),
    cy = Math.cos(y / 2);
  const sz = Math.sin(z / 2),
    cz = Math.cos(z / 2);
  return [
    sx * cy * cz - cx * sy * sz,
    cx * sy * cz + sx * cy * sz,
    cx * cy * sz - sx * sy * cz,
    cx * cy * cz + sx * sy * sz,
  ];
}

export function transform(
  position: Vec3 = [0, 0, 0],
  rotation: Vec3 | Quat = [0, 0, 0, 1],
  scale: number | Vec3 = 1,
) {
  finite(position, 3, "position");
  const size = typeof scale === "number" ? [scale, scale, scale] : scale;
  finite(size, 3, "scale");
  const [a, b, c] = size;
  const [x, y, z, w] = quaternion(rotation);
  return new Float32Array([
    a * (1 - 2 * (y * y + z * z)),
    a * 2 * (x * y + z * w),
    a * 2 * (x * z - y * w),
    0,
    b * 2 * (x * y - z * w),
    b * (1 - 2 * (x * x + z * z)),
    b * 2 * (y * z + x * w),
    0,
    c * 2 * (x * z + y * w),
    c * 2 * (y * z - x * w),
    c * (1 - 2 * (x * x + y * y)),
    0,
    ...position,
    1,
  ]);
}

export function multiply(a: Float32Array, b: Float32Array) {
  finite(a, 16, "left matrix");
  finite(b, 16, "right matrix");
  const result = new Float32Array(16);
  for (let col = 0; col < 16; col += 4) {
    for (let row = 0; row < 4; row++) {
      result[col + row] =
        a[row] * b[col] +
        a[row + 4] * b[col + 1] +
        a[row + 8] * b[col + 2] +
        a[row + 12] * b[col + 3];
    }
  }
  return result;
}

export function transformPoint(m: Float32Array, point: Vec3): Vec3 {
  finite(m, 16, "matrix");
  finite(point, 3, "point");
  const [x, y, z] = point;
  const w = m[3] * x + m[7] * y + m[11] * z + m[15];
  if (!w) throw new RangeError("Point at infinity has zero homogeneous weight");
  return [
    (m[0] * x + m[4] * y + m[8] * z + m[12]) / w,
    (m[1] * x + m[5] * y + m[9] * z + m[13]) / w,
    (m[2] * x + m[6] * y + m[10] * z + m[14]) / w,
  ];
}

export function invert(values: Float32Array) {
  finite(values, 16, "camera matrix");
  const rows = Array.from({ length: 4 }, (_, r) =>
    Array.from({ length: 8 }, (_, c) => (c < 4 ? values[c * 4 + r] : Number(c - 4 === r))),
  );
  for (let col = 0; col < 4; col++) {
    let pivot = col;
    for (let r = col + 1; r < 4; r++)
      if (Math.abs(rows[r][col]) > Math.abs(rows[pivot][col])) pivot = r;
    [rows[col], rows[pivot]] = [rows[pivot], rows[col]];
    const scale = rows[col][col];
    if (!scale) throw RangeError("Singular camera matrix");
    for (let c = 0; c < 8; c++) rows[col][c] /= scale;
    for (let r = 0; r < 4; r++) {
      if (col === r) continue;
      const factor = rows[r][col];
      for (let c = 0; c < 8; c++) rows[r][c] -= factor * rows[col][c];
    }
  }
  const inverse = Float32Array.from({ length: 16 }, (_, i) => rows[i % 4][4 + Math.floor(i / 4)]);
  if (!inverse.every(Number.isFinite)) throw RangeError("Invalid inverse camera matrix");
  return inverse;
}
