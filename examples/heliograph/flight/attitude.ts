import type { Quat, Vec3 } from "@crystal/physics";

export const dt = 1 / 60;

// Model +Z points forward. World heading is clockwise from north (−Z).
// Local pitch and bank are applied before the yaw into world space.
export function airframe(heading: number, pitch: number, bank: number): Quat {
  const h = (Math.PI - heading) * 0.5;
  const x = Math.sin(-pitch * 0.5),
    cx = Math.cos(pitch * 0.5);
  const y = Math.sin(h),
    cy = Math.cos(h);
  const z = Math.sin(bank * 0.5),
    cz = Math.cos(bank * 0.5);
  return [
    cy * x * cz + y * cx * z,
    y * cx * cz - cy * x * z,
    cy * cx * z - y * x * cz,
    cy * cx * cz + y * x * z,
  ];
}

// Relative rotation in world axes. Antipodal unit quaternions describe the
// same pose, including as the bearing crosses ±π. Limit impact recovery spin.
export function turnRate([a, b, c, d]: Quat, [x, y, z, w]: Quat): Vec3 {
  const i = d * x - a * w - y * c + z * b;
  const j = d * y - b * w - z * a + x * c;
  const k = d * z - c * w - x * b + y * a;
  const real = d * w + a * x + b * y + c * z;
  const n = Math.hypot(i, j, k);
  if (n < 1e-10) return [0, 0, 0];
  const rate = Math.min(5.4, (2 * Math.atan2(n, Math.abs(real))) / dt);
  const scale = (real < 0 ? -rate : rate) / n;
  return [i * scale, j * scale, k * scale];
}
