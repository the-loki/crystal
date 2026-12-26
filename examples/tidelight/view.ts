import type { Point } from "@crystal/2d";
import { arena } from "./play.ts";

export function viewport(width: number, height: number) {
  const portrait = width < height;
  const unit = portrait ? Math.min(1, width / 430) : Math.min(1.45, width / 1280, height / 760);
  const left = Math.max(26, width * (portrait ? 0.12 : 0.085));
  const top = Math.max(58, height * (portrait ? 0.205 : 0.18));
  const bottom = Math.max(52, height * (portrait ? 0.2 : 0.185));
  const span = width - 2 * left;
  const depth = height - top - bottom;
  const axes = (x: number, y: number) => (portrait ? { x: y, y: x } : { x, y });
  const clamp = (n: number) => Math.max(0, Math.min(1, n));
  function project(point: Point) {
    const uv = axes(point.x / arena.width, point.y / arena.height);
    return { x: left + span * uv.x, y: top + depth * uv.y };
  }
  function aim(point: Point) {
    const uv = axes(clamp((point.x - left) / span), clamp((point.y - top) / depth));
    return { x: uv.x * arena.width, y: uv.y * arena.height };
  }
  const scale = Math.min(
    portrait ? span / 600 : span / 1080,
    portrait ? depth / 1080 : depth / 600,
  );
  return { width, height, unit, portrait, axes, project, aim, scale };
}
export type View = ReturnType<typeof viewport>;
