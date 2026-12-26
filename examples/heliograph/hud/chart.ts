import type { Point, Rect } from "@crystal/2d";
import { type HeightAt, limit } from "../flight/terrain.ts";
import type { View } from "./layout.ts";

export function heights(size: number, at: HeightAt) {
  const field = new Float16Array(size * size);
  const pitch = (2 * limit) / size;
  for (let j = 0; j < size; j++) {
    const z = (j + 0.5) * pitch - limit;
    for (let i = 0; i < size; i++) field[j * size + i] = at((i + 0.5) * pitch - limit, z);
  }
  return field;
}
export function mapBox({ w, h, portrait, compact }: View): Rect {
  const width = portrait
    ? Math.min(w - 40, h - 272)
    : compact
      ? Math.min(w - 416, h - 92)
      : Math.min(w - 598, h - 134);
  const rail = portrait ? 0 : compact ? 359 : 476;
  return { x: (w - width - rail) / 2, y: portrait ? 74 : compact ? 71 : 88, width, height: width };
}
export function windowOn(box: Rect, x: number, z: number, level: number) {
  const range = (2 * limit) / 2 ** level;
  const start = (p: number) => Math.max(-limit, Math.min(limit - range, p - range * 0.5));
  return { box, startX: start(x), startZ: start(z), range, scale: box.width / range };
}
export type Chart = ReturnType<typeof windowOn>;
export function project({ box, startX, startZ, scale }: Chart, x: number, z: number): Point {
  return { x: box.x + (x - startX) * scale, y: box.y + (z - startZ) * scale };
}
export function unproject({ box, startX, startZ, scale }: Chart, u: number, v: number) {
  if (
    u < box.x - 1e-7 ||
    u > box.x + box.width + 1e-7 ||
    v < box.y - 1e-7 ||
    v > box.y + box.height + 1e-7
  )
    return;
  const bound = (a: number) => Math.min(limit, Math.max(-limit, a));
  return { x: bound(startX + (u - box.x) / scale), z: bound(startZ + (v - box.y) / scale) };
}
export function clip({ x, y, width, height }: Rect, a: Point, b: Point) {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  let low = 0,
    high = 1;
  for (const [delta, offset] of [
    [-dx, a.x - x],
    [dx, x + width - a.x],
    [-dy, a.y - y],
    [dy, y + height - a.y],
  ]) {
    if (!delta) {
      if (offset < 0) return;
      continue;
    }
    const t = offset / delta;
    if (delta < 0) low = Math.max(t, low);
    else high = Math.min(t, high);
    if (low >= high) return;
  }
  return [a.x + low * dx, a.y + low * dy, a.x + high * dx, a.y + high * dy] as const;
}
