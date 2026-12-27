import type { Vec3 } from "@crystal/geometry";
import type { Instance } from "@crystal/renderer";
import { height } from "./bronze.ts";

export const count = 156;
export function ease(from: number, to: number, t: number) {
  const u = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return u * u * (3 - 2 * u);
}

// Parameterize each chip directly by the unlock progress so rewind and stepping agree.
export function scatter(
  eye: Vec3,
  z: number,
  p: number,
  time: number,
  pool: Instance[],
  out: Instance[],
) {
  if (p === 0 || p === 1) return;
  for (let i = 0; i < count; i++) {
    const seed = ((i * 181) % 197) / 197;
    const angle = 2.39996323 * i;
    const side = i % 2 === 0 ? 1 : -1;
    const hub = i < 66;
    const spread = hub ? 0 : (i - 66) / (count - 66);
    const start = hub ? 0.055 + seed * 0.19 : 0.113 + spread * 0.477;
    const end = Math.min(0.997, start + 0.37 + ((i * 113) % 163) / 657);
    const u = (p - start) / (end - start);
    if (u <= 0 || u >= 1) continue;
    const chip = pool[i];
    const m = chip.model;
    const life = Math.sin(Math.PI * u);
    const x = hub
      ? Math.cos(angle) * (0.52 + u * (1.45 + seed * 2.49))
      : side * (0.38 + spread * 5.56 + u * 0.92);
    const launch = hub ? height + Math.sin(angle) * 0.58 : 0.23 + seed * 1.49;
    const y = launch + u * (0.68 + seed * 2.11) + life * 0.55;
    const depth = z + Math.sin(2.74 * i) * (0.33 + u * 1.41) + u * 0.4;
    const flutter = angle + time * 3.7 + u * seed * 9;
    const size = (0.026 + seed * 0.042) * life ** 0.51;
    const sx = size * (0.46 + 0.34 * Math.cos(flutter * 1.72));
    const sy = size * (1.14 + 0.94 * seed);
    const a = Math.cos(flutter),
      b = Math.sin(flutter);
    const dx = eye[0] - x,
      dz = depth - eye[2] || 0.0001;
    const len = Math.hypot(dx, dz);
    m[0] = (sx * a * dz) / len;
    m[1] = sx * b;
    m[2] = (sx * a * dx) / len;
    m[4] = (-sy * b * dz) / len;
    m[5] = sy * a;
    m[6] = (-sy * b * dx) / len;
    m[8] = -dx / len;
    m[10] = dz / len;
    m[12] = x;
    m[13] = y;
    m[14] = depth;
    chip.parameter = life * (0.52 + seed * 0.48);
    out.push(chip);
  }
}
