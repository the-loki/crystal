import { type Quat, transform, type Vec3 } from "@crystal/geometry";
import { carRestHeight } from "./kit.ts";
export interface WheelPose {
  readonly position: Vec3;
  readonly rotation: Quat;
}
const rest: WheelPose[] = Array.from({ length: 4 }, (_, i) => ({
  position: [i % 2 ? -0.8 : 0.8, 0.35 - carRestHeight, i < 2 ? 1.4 : -1.4],
  rotation: [0, 0, 0, 1],
}));

function column(
  target: Float32Array,
  base: Float32Array,
  i: number,
  x: number,
  y: number,
  z: number,
) {
  for (let j = 0; j < 3; j++)
    target[i + j] = base[j] * x + base[4 + j] * y + base[8 + j] * z + (i === 12 ? base[12 + j] : 0);
}
function wheel(
  target: Float32Array,
  caliper: Float32Array,
  base: Float32Array,
  pose: WheelPose,
  sign: number,
) {
  const [x, y, z, w] = pose.rotation,
    [a, b, c] = pose.position;
  const xx = 1 - 2 * (y * y + z * z),
    xy = 2 * (x * y + z * w),
    xz = 2 * (x * z - y * w);
  column(target, base, 0, xx * sign, xy * sign, xz * sign);
  column(target, base, 4, 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w));
  // Rotate the opposite wheel by pi around local Y to keep raised sidewall
  // markings right-handed. Only the stationary caliper needs a reflection.
  column(
    target,
    base,
    8,
    sign * 2 * (x * z + y * w),
    sign * 2 * (y * z - x * w),
    sign * (1 - 2 * (x * x + y * y)),
  );
  column(target, base, 12, a, b, c);
  const n = Math.hypot(xx, xz) || 1;
  column(caliper, base, 0, (xx * sign) / n, 0, (xz * sign) / n);
  column(caliper, base, 4, 0, 1, 0);
  column(caliper, base, 8, -xz / n, 0, xx / n);
  column(caliper, base, 12, a, b, c);
}

export function rig() {
  const body = transform(),
    rollers = rest.map(() => transform()),
    brakes = rest.map(() => transform());
  function update(base: Float32Array, poses: readonly WheelPose[] = rest) {
    if (base.length !== 16 || poses.length !== 4)
      throw RangeError("Expected a chassis matrix and four wheel poses");
    body.set(base);
    column(body, base, 12, 0, -carRestHeight, 0);
    for (let i = 0; i < 4; i++) wheel(rollers[i], brakes[i], base, poses[i], i % 2 ? -1 : 1);
  }
  return { body, rollers, brakes, update };
}
