import type { Rect } from "@crystal/2d";
import type { Optional } from "@crystal/core";

export type HudAction =
  | "start"
  | "retry"
  | "restart"
  | "pause"
  | "hud"
  | "attack"
  | "dodge"
  | "parry"
  | "burst"
  | "lock"
  | "move"
  | "jump"
  | "heal";

export interface HudState {
  phase: "title" | "play" | "down" | "victory";
  stage: "approach" | "court" | "bridge" | "heart" | "warden";
  paused: boolean;
  touch: boolean;
  hud: boolean;
  time: number;
  elapsed: number;
  health: number;
  stamina: number;
  energy: number;
  combo: number;
  comboRemaining?: number;
  action?: Optional<{
    button: "attack" | "parry" | "dodge" | "heal" | "burst" | "jump";
    progress: number;
    stroke?: number;
    window: boolean;
  }>;
  best: number;
  kills: number;
  deaths: number;
  flasks: number;
  danger?: Optional<{ angle: number; phase: number }>;
  damage: number;
  parry: number;
  flash: number;
  salute?: { age: number; parries: number };
  message: string;
  boss?: Optional<{ health: number; stage: 1 | 2 }>;
  targets: readonly {
    x: number;
    y: number;
    health: number;
    lock: boolean;
    boss: boolean;
    range?: number;
    hit?: number;
  }[];
  stick?: Optional<{ x: number; y: number; dx: number; dy: number }>;
}

export interface Button extends Rect {
  action: HudAction;
  round?: boolean;
}
export type View = ReturnType<typeof viewport>;
export const radius = 54;

export function viewport(width: number, height: number, touch: boolean) {
  if (!(width > 0 && height > 0 && Number.isFinite(width + height)))
    throw RangeError("Invalid HUD size");
  const portrait = width / height < 1.04;
  const compact = touch || portrait || width < 980 || height < 540;
  const scale = portrait
    ? Math.min(width / 390, height / 600)
    : compact
      ? Math.min(width / 778, height / 380)
      : Math.min(width / 1440, height / 756);
  const w = width / scale,
    h = height / scale;
  const center = portrait ? w * 0.5 : Math.max(w * 0.242, w * 0.5 - (compact ? 216 : 403));
  return { w, h, scale, touch, compact, portrait, center };
}

// Work in logical pixels and keep the selected opponent at its own projected
// height. A lower priority bar fades out before touching its neighbor.
export function enemyMeters(v: View, targets: HudState["targets"]) {
  const ordered = targets
    .filter((t) => !t.boss && t.health > 0)
    .sort((a, b) => Number(b.lock) - Number(a.lock) || (a.range ?? 0) - (b.range ?? 0));
  const meters = [];
  const k = v.compact ? 0.744 : 1;
  for (const t of ordered) {
    const width = (t.lock ? 99 : 73) * k;
    const edge = width * 0.5 + 12 * k;
    const x = Math.max(edge, Math.min(v.w - edge, t.x / v.scale));
    const y = Math.max(13 * k, t.y / v.scale);
    let alpha = t.lock ? 1 : 0.77;
    for (const front of meters) {
      const gap = Math.max(
        Math.abs(x - front.x) - (width + front.width) * 0.5 - 13 * k,
        Math.abs(y - front.y) - (front.lock ? 22 : 12) * k,
      );
      alpha = Math.min(alpha, gap / (9 * k));
    }
    if (alpha <= 0) continue;
    meters.push({ x, y, width, alpha, lock: t.lock, health: t.health, hit: t.hit ?? 0 });
  }
  return meters;
}

export function notice(v: View, message: string) {
  const response =
    message === "PERFECT GUARD" ||
    message === "LIFE RESTORED" ||
    message === "BUILD RESONANCE" ||
    message === "LOW STAMINA" ||
    message === "NO FLASKS" ||
    message === "HEALTH FULL";
  const side = response && !v.compact;
  const size = v.compact ? 16.5 : response ? 19 : 22;
  const x = side ? 192 : v.w / 2;
  const y = v.portrait ? 84 : v.compact ? 21 : side ? 121 : 49;
  const limit = v.portrait ? v.w - 42 : v.compact ? Math.min(v.w - 558, 381) : side ? 296 : 567;
  const text = Array.from(message.slice(0, 76)).slice(0, 38).join("");
  const label = v.compact ? (text.split(" / ").at(-1)?.trim() ?? text) : text;
  const width = Math.min(limit, size * (2.64 + label.length * 0.752));
  return { x, y, size, label, width };
}

export function stickRadius(width: number, height: number) {
  return radius * viewport(width, height, true).scale;
}

export function wardRank(elapsed: number, deaths: number, best: number) {
  const adjusted = elapsed + 16 * deaths - 0.8 * Math.min(20, best);
  if (!deaths && best >= 8 && adjusted <= 70) return "S";
  return adjusted <= 102 ? "A" : adjusted <= 142 ? "B" : "C";
}

function button(action: HudAction, x: number, y: number, width: number, height: number): Button {
  return { action, x: x - width / 2, y: y - height / 2, width, height };
}
export function results({ w, h, portrait, compact }: View) {
  const x = w * (portrait ? 0.5 : 0.256);
  const y = h * (portrait ? 0.163 : 0.394);
  const width = portrait ? Math.min(w * 0.94, 495) : Math.min(w * 0.433, compact ? 414 : 625);
  const k = portrait ? Math.min(width / 507, h / 943, 0.81) : Math.min(width / 552, h / 731, 1.106);
  return { x, y, width, k };
}
function pad(action: HudAction, x: number, y: number, r: number): Button {
  return { ...button(action, x, y, r * 2, r * 2), round: true };
}

function touchPads({ w, h, portrait }: View, pause: Button): Button[] {
  return [
    pause,
    pad("attack", w - 70, h - 78, 43),
    pad("dodge", w - 150, h - 51, 31),
    pad("parry", w - 149, h - 125, 32),
    pad("jump", w - 54, h - 160, 28),
    pad("burst", w - 121, h - 197, 28),
    pad("lock", w - 45, h - 227, 24),
    pad("heal", 53, h - 193, 26),
    { action: "move", x: 0, y: h * 0.5, width: w * (portrait ? 0.46 : 0.42), height: h * 0.5 },
  ];
}
function pauseMenu(v: View) {
  const { w, h, compact } = v;
  const size = compact ? 306 : 394;
  const y = h / 2 + (v.portrait ? 128 : compact ? 78 : 151);
  const keys = ["retry", "restart", "hud"] as const;
  return [
    button("pause", w / 2, y, size, compact ? 50 : 66),
    ...keys.map((action, i) =>
      button(
        action,
        w / 2 + ((i - 1) * size) / 3,
        y + (compact ? 55 : 72),
        size / 3 - 4,
        compact ? 45 : 57,
      ),
    ),
  ];
}

export function controls(v: View, s: Pick<HudState, "phase" | "hud" | "paused">): Button[] {
  if (s.paused) return pauseMenu(v);
  const { w, h, compact, portrait, center } = v;
  const pause = pad("pause", w - 36, 36, 23);
  if (!s.hud) return v.touch ? [pause] : [];
  if (s.phase === "title")
    return [
      button(
        "start",
        center,
        h * (portrait ? 0.795 : compact ? 0.74 : 0.696),
        portrait ? 277 : compact ? 216 : 338,
        compact ? 56 : 72,
      ),
    ];
  if (s.phase === "victory" || s.phase === "down") {
    const action = s.phase === "down" ? "retry" : "restart";
    return [
      button(
        action,
        results(v).x,
        h * (portrait ? 0.925 : 0.824),
        compact ? 252 : 326,
        compact ? 54 : 68,
      ),
    ];
  }
  return v.touch ? touchPads(v, pause) : [];
}

export function hit(
  targets: readonly Button[],
  x: number,
  y: number,
  scale: number,
): Optional<HudAction> {
  const u = x / scale,
    v = y / scale;
  for (const b of targets) {
    const dx = (u - b.x) / b.width - 0.5,
      dy = (v - b.y) / b.height - 0.5;
    if (b.round ? dx * dx + dy * dy <= 0.25 : Math.max(Math.abs(dx), Math.abs(dy)) <= 0.5)
      return b.action;
  }
}

export function indicator(v: View, angle: number, boss = false) {
  const k = v.compact ? 0.765 : 1;
  const dx = Math.sin(angle),
    dy = -Math.cos(angle);
  const x = v.w * (0.5 + dx * (v.portrait ? 0.321 : v.compact ? 0.219 : 0.356));
  // Round the bottom corners so that a rear bolt stays beneath the boots on short displays.
  const down = dy > 0 ? dy * (2 - dy) : dy;
  const y = v.portrait
    ? Math.max(184, 0.245 * v.h) + dy * 0.046 * v.h
    : v.h * (v.compact ? 0.567 + 0.366 * down : boss ? 0.51 + 0.293 * dy : 0.546 + 0.352 * dy);
  return { x, y, dx, dy, k };
}
