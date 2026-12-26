import { enemyMeters, type HudState, indicator, notice, type View } from "./layout.ts";
import { bone, bronze, deep, gold, ink, jade, type Paint, rose, tint, turn } from "./paint.ts";

export const shrines = {
  approach: "Rainfall Steps",
  court: "Court of Echoes",
  bridge: "The Hanging Span",
  heart: "Clockheart",
  warden: "Vesper’s Seal",
};

export function clock(elapsed: number) {
  const seconds = Math.max(0, Math.floor(elapsed));
  return [Math.floor(seconds / 60), seconds % 60].map((n) => String(n).padStart(2, "0")).join(":");
}

function vitals(p: Paint, v: View, s: HudState) {
  const k = v.portrait ? 0.615 : v.compact ? 0.732 : 1;
  const x = 77 * k,
    y = 71 * k;
  const ready = s.energy >= 0.999;
  const span = v.portrait ? 211 : v.compact ? 246 : 279;
  p.glow(x + 56 * k, y, 307 * k, 86 * k, tint(ink, 0.81));
  p.meter(x + 20 * k, y - 9 * k, span * k, 16 * k, s.health, rose, 5);
  p.meter(x + 21 * k, y + 8 * k, (span - 56) * k, 10 * k, s.stamina, jade, 4);
  p.diamond(x + (span + 26) * k, y - 9 * k, 3.4 * k, gold);
  p.arc(x, y, 43 * k, 43 * k, deep);
  p.arc(x, y, 41 * k, 6 * k, ink);
  p.arc(x, y, 39.8 * k, 3.8 * k, bronze, s.energy, ready ? bone : gold);
  if (ready) p.glow(x, y, 43 * k, 43 * k, tint(jade, 0.28 + 0.12 * Math.sin(s.time * 5)));
  p.art(p.wheel, x, y, 83 * k, 83 * k, tint(gold, 0.84), s.time * 0.032);
  const angle = s.energy * 2 * Math.PI;
  if (s.energy > 0)
    p.diamond(x + 38 * k * Math.sin(angle), y - 38 * k * Math.cos(angle), 3.85 * k, bone);
  p.icon("blade", x, y, 47 * k, ready ? bone : gold);
  p.icon("jewel", x, y - 4 * k, 21 * k, jade);
}

function location(p: Paint, v: View, s: HudState) {
  const { w, portrait, compact, touch } = v;
  const k = portrait ? 0.71 : compact ? 0.78 : 1;
  const x = w - (touch ? 73 : 46),
    y = 51 * k;
  p.glow(x - 64 * k, y + 17 * k, 210 * k, 91 * k, tint(ink, 0.91));
  p.text(shrines[s.stage], x, y, 23 * k, bone, "right", 1.04 * k, (portrait ? 129 : 251) * k);
  p.line(x - 152 * k, y + 17 * k, x, y + 17 * k, tint(gold, 0.8), 1);
  p.diamond(x - 152 * k, y + 17 * k, 3.8 * k, gold);
  p.text(clock(s.elapsed), x, y + 33 * k, 16.5 * k, gold, "right", 1.12 * k, 104 * k, true);
  p.icon("attack", x - 129 * k, y + 33 * k, 17 * k, gold);
  p.text(String(s.kills), x - 114 * k, y + 33 * k, 16 * k, bone, "left", 0, 39 * k, true);
}

function opponents(p: Paint, v: View, s: HudState) {
  const k = v.compact ? 0.744 : 1;
  for (const { x, y, width, health, lock, alpha, hit } of enemyMeters(v, s.targets)) {
    const left = x - width * 0.5;
    p.glow(x, y, width * 0.87, 21 * k, tint(ink, 0.57 * alpha));
    p.meter(left, y, width, (lock ? 9 : 6) * k, health, tint(rose, alpha));
    if (hit > 0.01) {
      const at = left + width * health;
      p.glow(at, y, 16 * k, 16 * k, tint(gold, 0.49 * hit * alpha));
      p.diamond(at, y, (2.6 + hit * 4.9) * k, tint(bone, alpha * hit));
    }
    if (!lock) continue;
    for (const side of [-1, 1]) {
      const edge = x + side * (width / 2 + 4.1 * k);
      p.diamond(edge, y, 5.4 * k, gold);
      p.diamond(edge, y, 2.9 * k, ink);
      p.line(edge, y - 2 * k, edge - side * 8 * k, y - 8 * k, bone, 1.2 * k);
      p.line(edge - side * 8 * k, y - 8 * k, x, y - 8 * k, tint(gold, 0.79), k);
    }
    p.diamond(x, y + 8 * k, 7 * k, deep);
    p.diamond(x, y + 8 * k, 5 * k, jade);
    p.diamond(x, y + 7 * k, 2.3 * k, bone);
  }
  for (const t of s.targets) {
    if (!t.boss || !t.lock || t.health <= 0) continue;
    const x = t.x / v.scale,
      y = t.y / v.scale;
    const top = v.portrait ? 154 : v.compact ? 98 : 0;
    const alert = notice(v, s.message).y;
    if (y < top || (s.message && s.flash > 0.08 && Math.abs(y - alert) < 42)) continue;
    const r = v.compact ? 12 : 16;
    p.glow(x, y, r * 1.55, r * 1.55, tint(ink, 0.91));
    p.icon("target", x, y, 2.1 * r, bone, s.time * 0.34);
    p.diamond(x, y, r * 0.246, jade);
  }
}

function bossBar(p: Paint, v: View, s: HudState) {
  if (!s.boss) return;
  const { w, h, compact, portrait } = v;
  const k = compact ? 0.735 : 1;
  const x = w / 2,
    y = portrait ? 131 : compact ? 73 : h - 55;
  const width = portrait ? w * 0.817 : compact ? w * 0.353 : 573;
  p.ink(x, y - 13 * k, width * 1.29, 78 * k, tint(ink, 0.76));
  p.meter(x - width / 2, y, width, 15 * k, s.boss.health, rose, 8);
  p.text("VESPER, THE HOUR WARDEN", x, y - 24 * k, 19 * k, bone, "center", 2.26 * k, width * 0.88);
  if (s.targets.some((t) => t.lock && t.boss))
    p.icon("target", x - width * 0.47, y - 24 * k, 21 * k, jade);
  for (const side of [-1, 1]) {
    const tip = x + side * (width * 0.5 + 7 * k);
    p.diamond(tip, y, 6 * k, gold);
    p.diamond(tip, y, 3 * k, ink);
    p.diamond(x + side * 7 * k, y + 15 * k, 4 * k, side < 0 || s.boss.stage === 2 ? gold : bronze);
  }
}

function chain(p: Paint, v: View, s: HudState) {
  if (s.combo < 2) return;
  const k = v.compact ? 0.69 : 1;
  const x = v.w - (v.portrait ? 47 : 103) * k;
  const y = v.portrait ? v.h * 0.306 : v.compact ? 104 : v.h * 0.334;
  const remaining = s.comboRemaining ?? 1;
  const pulse = Math.max(0, remaining * 9 - 8) ** 2;
  const r = (43.5 + 3.51 * pulse) * k;
  const shade = remaining < 0.22 ? rose : gold;
  p.glow(x, y, 85 * k, 84 * k, tint(ink, 0.86));
  p.arc(x, y, r, r, tint(ink, 0.256));
  p.arc(x, y, r, 1.42 * k, tint(bronze, 0.57));
  p.arc(x, y, r, 2.28 * k, shade, remaining, bone);
  const angle = turn * remaining;
  p.diamond(x + r * Math.sin(angle), y - r * Math.cos(angle), 4.5 * k, bone);
  p.text(String(s.combo), x, y - 7 * k, (47 + 6 * pulse) * k, shade, "center", 0, 71 * k);
  p.text("HITS", x, y + 22 * k, 12.6 * k, bone, "center", 2.91 * k);
}
function message(p: Paint, v: View, s: HudState) {
  if (!s.message || s.flash <= 0) return;
  const { x, y, size, label, width } = notice(v, s.message);
  const parry = label === "PERFECT GUARD";
  const accent = parry ? jade : gold;
  const a = s.flash;
  const spread = width * 0.5;
  p.glow(x, y, width * 0.88, size * 1.81, tint(ink, 0.766 * a));
  p.ink(x, y, width * 1.27, size * 2.12, tint(ink, 0.627 * a));
  p.text(
    label,
    x,
    y,
    size,
    tint(parry ? jade : bone, a),
    "center",
    size * 0.074,
    width - size * 1.26,
  );
  for (const side of [-1, 1]) {
    const tip = x + side * spread;
    const cap = y + size * 0.782;
    p.diamond(tip, y, size * 0.19, tint(accent, a));
    p.line(
      tip - side * size * 0.12,
      y + size * 0.32,
      tip - side * size * 0.659,
      cap,
      tint(accent, 0.72 * a),
      0.93,
    );
    p.line(
      tip - side * size * 0.659,
      cap,
      x + side * size * 0.48,
      cap,
      tint(accent, 0.39 * a),
      0.94,
    );
  }
  p.diamond(x, y + size * 0.782, size * 0.128, tint(accent, a));
}

function impact(p: Paint, v: View, s: HudState) {
  const amount = Math.max(s.damage, s.parry);
  if (amount < 0.002) return;
  const color = s.damage > s.parry ? rose : jade;
  const edge = tint(color, amount * 0.61),
    clear = tint(color, 0);
  const { w, h } = v;
  p.fade(0, 0, w, h * 0.159, edge, clear, "vertical");
  p.fade(0, h * 0.841, w, h * 0.159, clear, edge, "vertical");
  p.fade(0, 0, w * 0.137, h, edge, clear);
  p.fade(w * 0.863, 0, w * 0.137, h, clear, edge);
}

function warning(p: Paint, v: View, { danger, boss }: HudState) {
  if (!danger) return;
  const { angle, phase } = danger;
  const { x, y, dx, dy, k } = indicator(v, angle, !!boss);
  const radius = Math.min(v.w, v.h) * 0.29;
  const cx = x - dx * radius,
    cy = y - dy * radius;
  const hot = phase ** 3;
  const stretch = (16 + hot * 9) * k;
  p.glow(x, y, 86 * k, 71 * k, tint(ink, 0.79));
  p.glow(x, y, 47 * k, 42 * k, tint(rose, 0.32 + 0.49 * hot));
  const sweep = ((32 + phase * 18) * k) / radius;
  p.arc(
    cx,
    cy,
    radius,
    5 * k,
    tint(ink, 0.85),
    sweep / Math.PI,
    tint(ink, 0.85),
    angle - Math.PI / 2 - sweep,
  );
  p.arc(cx, cy, radius, 2.7 * k, rose, sweep / Math.PI, rose, angle - Math.PI / 2 - sweep);
  const u = x + dx * stretch,
    w = y + dy * stretch;
  for (const side of [-1, 1]) {
    const a = x + side * dy * 22 * k,
      b = y - side * dx * 22 * k;
    p.line(a, b, u, w, ink, 7.8 * k);
    p.line(a, b, u, w, rose, 5.4 * k);
    p.line(a, b, u, w, tint(bone, phase), 1.79 * k);
  }
  p.diamond(x, y, 6.87 * k, ink);
  p.diamond(x, y, 4.78 * k, phase > 0.72 ? bone : gold);
}

export function battle(p: Paint, v: View, s: HudState) {
  impact(p, v, s);
  opponents(p, v, s);
  warning(p, v, s);
  vitals(p, v, s);
  location(p, v, s);
  bossBar(p, v, s);
  chain(p, v, s);
  message(p, v, s);
}
