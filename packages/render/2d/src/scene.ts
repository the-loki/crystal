import type { Optional } from "@crystal/core";
export interface Point {
  x: number;
  y: number;
}
export interface Rect extends Point {
  width: number;
  height: number;
}
export type Mat2D = readonly [number, number, number, number, number, number];

export function transformPoint([a, b, c, d, e, f]: Mat2D, { x, y }: Point): Point {
  return { x: a * x + c * y + e, y: b * x + d * y + f };
}

export function compose([a, b, c, d, e, f]: Mat2D, [i, j, k, l, m, n]: Mat2D): Mat2D {
  return [
    a * i + c * j,
    b * i + d * j,
    a * k + c * l,
    b * k + d * l,
    a * m + c * n + e,
    b * m + d * n + f,
  ];
}

export function invert([a, b, c, d, e, f]: Mat2D): Mat2D {
  const determinant = a * d - b * c;
  if (!determinant || !Number.isFinite(determinant))
    throw new RangeError("Transform must be invertible.");
  return [
    d / determinant,
    -b / determinant,
    -c / determinant,
    a / determinant,
    (c * f - d * e) / determinant,
    (b * e - a * f) / determinant,
  ];
}

export function camera2D(
  { x, y, rotation = 0, zoom = 1 }: Point & { rotation?: number; zoom?: number },
  width: number,
  height: number,
): Mat2D {
  if (!(zoom > 0 && Number.isFinite(zoom)))
    throw new RangeError("Zoom must be positive and finite.");
  const a = Math.cos(rotation) * zoom;
  const b = -Math.sin(rotation) * zoom;
  return [a, b, -b, a, width / 2 - a * x + b * y, height / 2 - b * x - a * y];
}

export interface Circle extends Point {
  radius: number;
}

export function intersect(a: Rect, b: Rect): Optional<Rect> {
  const x = Math.max(a.x, b.x),
    y = Math.max(a.y, b.y);
  const width = Math.min(a.x + a.width, b.x + b.width) - x;
  const height = Math.min(a.y + a.height, b.y + b.height) - y;
  if (width > 0 && height > 0) return { x, y, width, height };
}

function nearCircle(ball: Circle, box: Rect) {
  const dx = Math.max(box.x - ball.x, 0, ball.x - box.x - box.width);
  const dy = Math.max(box.y - ball.y, 0, ball.y - box.y - box.height);
  return (
    ball.radius > 0 &&
    box.width > 0 &&
    box.height > 0 &&
    dx * dx + dy * dy < ball.radius * ball.radius
  );
}

export function overlaps(a: Circle | Rect, b: Circle | Rect): boolean {
  if (!("width" in a)) {
    if ("width" in b) return nearCircle(a, b);
    const r = a.radius + b.radius;
    return a.radius > 0 && b.radius > 0 && (a.x - b.x) ** 2 + (a.y - b.y) ** 2 < r * r;
  }
  if (!("width" in b)) return nearCircle(b, a);
  return (
    a.width > 0 &&
    a.height > 0 &&
    b.width > 0 &&
    b.height > 0 &&
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

export function frameAt(seconds: number, frames: number, fps: number, loop = true): number {
  if (!Number.isSafeInteger(frames) || frames < 1 || !(fps > 0) || !Number.isFinite(seconds * fps))
    throw new RangeError("Invalid animation timing.");
  const index = Math.floor(Math.max(seconds, 0) * fps);
  return loop ? index % frames : Math.min(frames - 1, index);
}

export function atlasFrame(index: number, columns: number, width: number, height: number): Rect {
  if (
    !Number.isSafeInteger(index) ||
    index < 0 ||
    !Number.isSafeInteger(columns) ||
    columns < 1 ||
    !(width > 0 && height > 0 && Number.isFinite(width + height))
  )
    throw new RangeError("Invalid atlas cell.");
  return { x: (index % columns) * width, y: Math.floor(index / columns) * height, width, height };
}
