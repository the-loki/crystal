export interface Point {
  x: number;
  z: number;
}
export const clamp = (x: number, low = 0, high = 1) => Math.min(high, Math.max(x, low));
export const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.z - a.z);
export const heading = (a: Point, b: Point) => Math.atan2(b.x - a.x, b.z - a.z);
export function deltaYaw(a: number, b: number) {
  return Math.atan2(Math.sin(b - a), Math.cos(b - a));
}
export function move(p: Point, yaw: number, length: number) {
  p.x += Math.sin(yaw) * length;
  p.z += Math.cos(yaw) * length;
}
export function arcContains(
  origin: Point & { yaw: number },
  target: Point,
  reach: number,
  half: number,
  radius: number,
) {
  const d = distance(origin, target);
  if (d > reach + radius) return false;
  if (d <= radius) return true;
  return Math.abs(deltaYaw(origin.yaw, heading(origin, target))) <= half + Math.asin(radius / d);
}

// Project onto the nearest walkable piece, keeping room for parapets and brazier bases.
export function confine(p: Point, radius: number) {
  const { x, z } = p;
  const edge = 4.94 - radius;
  const lane = { x: clamp(x, -edge, edge), z: clamp(z, -31.4 + radius, 38 - radius) };
  const center = z < 23 ? 0 : 54;
  const reach = (center === 0 ? 14.88 : 18.72) - radius;
  const d = Math.hypot(x, z - center);
  if (d <= reach) return;
  if (distance(lane, p) <= d - reach) {
    p.x = lane.x;
    p.z = lane.z;
  } else {
    p.x = (x * reach) / d;
    p.z = center + ((z - center) * reach) / d;
  }
}
