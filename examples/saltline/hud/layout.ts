import type { Rect } from "@crystal/2d";
import type { Optional } from "@crystal/core";
import type { VehicleState } from "@crystal/physics";
import type { Driver, Session } from "../field.ts";

export type HudAction =
  | "left"
  | "right"
  | "gas"
  | "brake"
  | "handbrake"
  | "boost"
  | "launch"
  | "restart"
  | "recover"
  | "pause"
  | "camera"
  | "assist"
  | "hud";
export interface HudState {
  session: Session;
  drivers: readonly Driver[];
  car?: Optional<Pick<VehicleState, "gear" | "rpm" | "speed">>;
  paused: boolean;
  touch: boolean;
  time: number;
}
export interface Target extends Rect {
  action: HudAction;
}
export function viewport(width: number, height: number, touch: boolean) {
  if (!(width > 0 && height > 0 && Number.isFinite(width + height)))
    throw RangeError("Invalid HUD dimensions");
  const portrait = width / height < 1.07;
  const compact = touch || portrait || width < 980 || height < 540;
  const scale = portrait
    ? Math.min(width / 400, height / 615)
    : compact
      ? Math.min(width / 800, height / 390)
      : Math.min(width / 1440, height / 758);
  const w = width / scale,
    h = height / scale;
  const x = portrait ? 26 : compact ? 36 : Math.max(60, (w - 1730) / 2);
  return { w, h, x, scale, portrait, compact };
}
export type Viewport = ReturnType<typeof viewport>;
function target(action: HudAction, x: number, y: number, width: number, height: number): Target {
  return { action, x, y, width, height };
}
function overlay(view: Viewport) {
  const { w, h, x, portrait, compact } = view;
  const width = portrait ? w - 2 * x : compact ? 348 : 497;
  const y = portrait ? h * 0.62 : compact ? h - 128 : h * 0.704;
  const keys = ["restart", "camera", "recover", "assist", "hud"] as const;
  const size = (width - 24) / keys.length;
  return [
    target("pause", x, y, width, compact ? 53 : 68),
    ...keys.map((action, i) =>
      target(action, x + i * (size + 6), y + (compact ? 63 : 84), size, compact ? 46 : 60),
    ),
  ];
}
function pedals({ w, h }: Viewport) {
  return [
    target("left", 14, h - 84, 66, 69),
    target("right", 89, h - 84, 66, 69),
    target("handbrake", 18, h - 147, 61, 54),
    target("brake", w - 161, h - 84, 61, 69),
    target("gas", w - 91, h - 114, 76, 99),
    target("boost", w - 159, h - 148, 57, 55),
    target("pause", w - 59, 13, 46, 46),
  ];
}
export function buttons(view: Viewport, state: HudState): Target[] {
  const { x, w, h, portrait, compact } = view;
  if (state.paused) return overlay(view);
  if (!state.session.hud) return state.touch ? [target("pause", w - 59, 13, 46, 46)] : [];
  const phase = state.session.phase;
  if (phase === "showcase") {
    if (portrait) return [target("launch", x, h - (state.touch ? 103 : 184), w - x * 2, 63)];
    return [
      target("launch", x, compact ? h * 0.614 : h * 0.611, compact ? 231 : 317, compact ? 54 : 76),
    ];
  }
  if (phase === "finish") {
    if (portrait) return [target("restart", x, h - 91, w - x * 2, 59)];
    return [target("restart", x, h - (compact ? 83 : 134), compact ? 260 : 327, compact ? 55 : 72)];
  }
  return state.touch ? pedals(view) : [];
}
export function hit(
  boxes: readonly Target[],
  x: number,
  y: number,
  scale: number,
): Optional<HudAction> {
  const u = x / scale,
    v = y / scale;
  return boxes.find((b) => u >= b.x && v >= b.y && u < b.x + b.width && v < b.y + b.height)?.action;
}

// The car occupies the lower half of portrait shots after the victory pan.
// Timer and restart stay live while the standings slide in beside the car.
export function resultLayout(v: Viewport, cta: Target, summary: number) {
  const { w, h, x, portrait } = v;
  const scale = portrait
    ? Math.min((w - 2 * x) / 512, (h * 0.491 - 21) / 469)
    : Math.min(1.34, (cta.y - 38) / 523, (w * 0.496 - x) / 512);
  const left = portrait ? (w - 505 * scale) * 0.5 : x;
  const top = portrait ? h * 0.028 : Math.max(19, (cta.y - 469 * scale) * 0.489);
  const u = Math.min(1, Math.max(0, (summary - 0.279) / 0.804));
  const reveal = u * u * (3 - 2 * u);
  const opacity = Math.max(0, (reveal - 0.298) / 0.702);
  const sheet = left - (1 - opacity) * 16 * scale;
  return { left, top, sheet, scale, reveal, opacity };
}
