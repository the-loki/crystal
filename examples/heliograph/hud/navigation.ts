import type { Vec3 } from "@crystal/geometry";
import type { View } from "./layout.ts";

export const two = (v: number) => String(Math.floor(v)).padStart(2, "0");
export const chrono = (ticks: number) => `${two(ticks / 3600)}:${two((ticks / 60) % 60)}`;
export function azimuth(angle: number) {
  const degrees = Math.round((angle * 180) / Math.PI);
  return String(((degrees % 360) + 360) % 360).padStart(3, "0");
}
export function rangeText(meters: number) {
  const n = Math.round(meters);
  if (n < 1000) return `${n} M`;
  return `${(meters / 1000).toFixed(n < 10000 ? 2 : 1)} KM`;
}

export function locator(v: View, m: Float32Array, [x, y, z]: Vec3, onboard = false) {
  const row = (n: number) => x * m[n] + y * m[n + 4] + z * m[n + 8] + m[n + 12];
  const x0 = v.w * 0.5,
    y0 = v.h * 0.5;
  const depth = row(3);
  const left = x0 - (v.portrait ? 38 : onboard && v.touch ? 155 : 67);
  const top = onboard
    ? v.portrait
      ? 175
      : v.compact
        ? 108
        : 132
    : v.portrait
      ? 131
      : v.compact
        ? 86
        : 115;
  const base = Math.max(v.touch ? 169 : v.compact ? 93 : 142, onboard ? v.h * 0.346 : 0);
  let dx = row(0) * x0,
    dy = -row(1) * y0;
  if (depth <= 0 && Math.hypot(dx, dy) < 1e-3) {
    dx = 0;
    dy = 1;
  }
  const cut = Math.max(Math.abs(dx) / left, dy > 0 ? dy / (y0 - base) : -dy / (y0 - top));
  const scale = 1 / Math.max(cut, depth, 1e-5);
  const rotation = Math.atan2(dx, -dy);
  return { x: x0 + dx * scale, y: y0 + dy * scale, visible: depth > 0.1 && cut <= depth, rotation };
}
