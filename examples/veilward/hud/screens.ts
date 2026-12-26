import { actions as drawActions } from "./actions.ts";
import { battle, clock, shrines } from "./battle.ts";
import { type Button, type HudState, type View, wardRank } from "./layout.ts";
import { bone, deep, gold, ink, jade, type Paint, rose, tint } from "./paint.ts";

function gem(p: Paint, x: number, y: number, h: number) {
  p.glow(x, y, h * 0.45, h * 0.57, tint(jade, 0.2));
  p.icon("blade", x, y, h, gold);
  p.icon("jewel", x, y - h * 0.089, h * 0.49, jade);
}

function crest(p: Paint, x: number, y: number, r: number, time: number) {
  p.glow(x, y, r * 1.8, r * 1.65, tint(ink, 0.9));
  p.art(p.wheel, x, y, 2 * r, 2 * r, tint(gold, 0.96), time * 0.052);
  gem(p, x, y, r * 1.31);
  for (const side of [-1, 1]) {
    p.line(x + side * 0.81 * r, y, x + side * 2.14 * r, y, tint(gold, 0.53), r * 0.014);
    p.diamond(x + side * 1.4 * r, y, r * 0.058, gold);
    p.diamond(x + side * 2.16 * r, y, r * 0.029, bone);
  }
}

const actions = {
  start: "Begin journey",
  retry: "Try again",
  restart: "New journey",
  pause: "Resume",
};
function primary(p: Paint, b: Button, touch: boolean, time: number) {
  const w = b.width,
    h = b.height;
  const x = b.x + w / 2,
    y = b.y + h / 2;
  const label = actions[b.action as keyof typeof actions];
  const key = b.action === "start" ? "Enter" : b.action === "pause" ? "Esc" : "R";
  const light = 0.72 + 0.23 * Math.sin(time * 2.8);
  p.ink(x, y, w * 1.29, h * 1.12, tint(ink, 0.88), 0.018);
  p.ink(x, y, w * 1.21, h * 0.94, tint(deep, 0.89));
  p.glow(x, y, w * 0.6, h * 0.55, tint(jade, 0.116));
  for (const side of [-1, 1]) {
    const a = x + side * w * 0.47;
    p.diamond(a, y, 6, gold);
    p.diamond(a, y, 3, ink);
    p.line(a, y - h * 0.208, a - side * h * 0.19, y - h * 0.39, gold, 1);
    p.line(a, y + h * 0.208, a - side * h * 0.19, y + h * 0.39, gold, 1);
    for (const dir of [-1, 1]) {
      const top = y + h * 0.39 * dir;
      p.line(a - side * h * 0.19, top, x, top, tint(gold, 0.78), 0.96);
    }
    p.icon("star", a, y, 18, tint(bone, light));
  }
  const font = h * 0.359;
  const offset = touch ? 0 : w * 0.129;
  if (!touch) {
    p.text(key, x - w * 0.279, y, h * 0.229, gold, "center", 0.5, w * 0.2, true);
    p.diamond(x - w * 0.149, y, 2.65, gold);
  }
  p.text(
    label,
    x + offset,
    y - 1,
    font,
    bone,
    "center",
    font * 0.041,
    touch ? w * 0.78 : w * 0.525,
  );
}

const guide = [
  ["WASD", "Move"],
  ["Drag", "Look"],
  ["J", "Strike"],
  ["K", "Parry"],
  ["Shift", "Roll"],
  ["Space", "Jump"],
  ["Q", "Lock"],
  ["E", "Burst"],
  ["F", "Heal"],
  ["Esc", "Pause"],
];
function footer(p: Paint, v: View) {
  const { w, h, touch, compact, portrait } = v;
  const y = h - (compact ? 24 : 40);
  p.fade(0, h * 0.79, w, h * 0.21, tint(ink, 0), tint(ink, 0.86), "vertical");
  if (touch) {
    p.text(
      "Drag left to move     ·     Drag right to look",
      w / 2,
      y,
      14.8,
      bone,
      "center",
      0.39,
      w * 0.91,
    );
    return;
  }
  const step = compact ? 70 : 122;
  const count = portrait ? 5 : guide.length;
  guide.forEach(([key, label], i) => {
    const x = w / 2 + ((i % count) - (count - 1) / 2) * step;
    const row = y - (portrait && i < 5 ? 27 : 0);
    const em = compact ? 11.6 : 16;
    const keyW = p.text(key, x - 4, row, em * 0.87, gold, "right", 0.25, step * 0.45, true);
    p.rect(x - keyW - 9, row - em * 0.779, keyW + 10, em * 1.56, tint(deep, 0.72), 2.5);
    p.text(label, x + 8, row, em, bone, "left", 0.24, step * 0.5);
  });
}

function title(p: Paint, v: View, s: HudState, b: Button) {
  const { w, h, center: x, portrait, compact } = v;
  const width = portrait ? Math.min(w * 0.97, 496, h * 0.52) : compact ? 356 : 611;
  const y = portrait ? Math.max(h * 0.207, 42 + width * 0.376) : h * 0.448;
  if (portrait) p.fade(0, 0, w, h * 0.49, tint(ink, 0.82), tint(ink, 0), "vertical");
  else p.fade(0, 0, w * 0.61, h, tint(ink, 0.894), tint(ink, 0));
  p.glow(x, y, width * 0.76, width * 0.53, tint(ink, 0.845));
  p.ink(x, y, width * 1.27, width * 0.332, tint(ink, 0.45));
  crest(p, x, y - width * 0.268, width * 0.108, s.time);
  const height = (width * 480) / 1712;
  p.art(p.logo, x, y + 2.7, width, height, tint(ink, 0.96));
  p.art(p.logo, x, y, width, height, [1, 1, 1, 1]);
  primary(p, b, s.touch, s.time);
  footer(p, v);
}

const keys = [
  ["WASD", "Move"],
  ["Drag", "Look around"],
  ["J / LMB", "Strike"],
  ["K / RMB", "Parry"],
  ["Q / MMB", "Lock target"],
  ["Shift", "Roll"],
  ["Space", "Jump"],
  ["E", "Burst"],
  ["F", "Heal"],
  ["R", "Retry"],
  ["H", "Toggle HUD"],
  ["Esc", "Pause"],
];
const gestures = [
  ["move", "Move"],
  ["look", "Look around"],
  ["attack", "Strike"],
  ["parry", "Parry"],
  ["dodge", "Roll"],
  ["jump", "Jump"],
  ["burst", "Burst"],
  ["heal", "Heal"],
  ["lock", "Lock target"],
  ["pause", "Pause"],
] as const;

function veil(p: Paint, v: View, s: HudState) {
  const { w, h } = v;
  if (s.phase === "victory" && !s.paused && !v.portrait) {
    p.fade(0, 0, w, h, tint(ink, 0.72), tint(ink, 0.19), "horizontal");
  } else p.rect(0, 0, w, h, tint(ink, s.paused ? 0.658 : 0.56));
  p.glow(w / 2, h / 2, w * 0.53, h * 0.91, tint(ink, 0.88));
  if (!s.paused && s.phase === "down")
    p.fade(0, 0, w, h, tint(rose, 0), tint(rose, 0.14), "radial");
  const side = Math.min(w * 0.96, h * 0.92);
  p.art(p.wheel, w * 0.5, h * 0.466, side, side, tint(gold, 0.051), s.time * 0.015);
}
function rule(p: Paint, x: number, y: number, w: number) {
  for (const sign of [-1, 1]) {
    p.line(x + 13 * sign, y, x + w * 0.5 * sign, y, tint(gold, 0.69), 0.9);
    p.diamond(x + w * 0.5 * sign, y, 2.4, gold);
  }
  p.diamond(x, y, 4.6, gold);
  p.diamond(x, y, 2, deep);
}
function guidebook(p: Paint, v: View) {
  const { portrait, compact, touch, w, h } = v;
  const distance = portrait ? w * 0.227 : compact ? 126 : 181;
  const labels = touch ? gestures : keys;
  const n = labels.length / 2;
  const k = portrait ? 0.737 : compact ? 0.78 : 1;
  const row = (portrait ? 40 : compact ? 34 : 36) * k;
  const mid = h / 2 - (portrait ? 13 : compact ? 31 : 50);
  for (let i = 0; i < labels.length; i++) {
    const x = w / 2 + (i >= n ? 1 : -1) * distance;
    const y = mid + ((i % n) - (n - 1) * 0.5) * row;
    const [key, label] = labels[i];
    const action = gestures[i]?.[0];
    if (touch && action !== "move" && action !== "look")
      p.icon(action, x - 37 * k, y, 22 * k, gold);
    else {
      const hot = touch ? (action === "move" ? "Drag left" : "Drag right") : key;
      p.text(hot, x - 17 * k, y, 15 * k, gold, "right", 0.29 * k, distance - 17 * k, true);
    }
    p.diamond(x - 6 * k, y, 1.85 * k, gold);
    p.text(label, x + 5 * k, y, 20 * k, bone, "left", 0.17 * k, distance - 12 * k);
  }
}

function pause(p: Paint, v: View, s: HudState, buttons: Button[]) {
  const { compact, portrait, w, h } = v;
  const k = compact ? 0.74 : 1;
  const y = h / 2 - (portrait ? 145 : compact ? 151 : 222);
  p.text("Journey paused", w / 2, y, 43 * k, bone, "center", 2.1 * k);
  rule(p, w / 2, y + 38 * k, compact ? 282 : 472);
  guidebook(p, v);
  primary(p, buttons[0], s.touch, s.time);
  const labels = ["Retry", "Restart", s.hud ? "Hide HUD" : "Show HUD"];
  buttons.slice(1).forEach((b, i) => {
    const x = b.x + b.width * 0.5,
      mid = b.y + b.height * 0.5;
    if (i) p.diamond(b.x - 2, mid, 2.38, gold);
    p.text(labels[i], x, mid, k * 20, gold, "center", 0.5, b.width * 0.94);
  });
}

function fallen(p: Paint, v: View, s: HudState, b: Button) {
  const { compact, w, h } = v;
  const x = w / 2,
    k = compact ? 0.681 : 1;
  const y = h * 0.457;
  p.glow(x, y - 98 * k, 232 * k, 124 * k, tint(rose, 0.084));
  p.art(p.wheel, x, y - 98 * k, 132 * k, 132 * k, tint(rose, 0.89), -s.time * 0.091);
  p.icon("blade", x, y - 98 * k, 81 * k, rose, Math.PI);
  p.text("The veil falls", x, y + 6 * k, 59 * k, bone, "center", 3.4 * k, w * 0.9);
  rule(p, x, y + 53 * k, 324 * k);
  p.text(shrines[s.stage], x, y + 93 * k, 24 * k, gold, "center", 1.78 * k);
  p.text(clock(s.elapsed), x, y + 127 * k, 18 * k, bone, "center", 1 * k);
  primary(p, b, s.touch, s.time);
}

function victory(p: Paint, v: View, s: HudState, b: Button) {
  const { w, h, compact, portrait } = v;
  const center = w / 2;
  const k = portrait ? 0.735 : compact ? 0.61 : 1;
  const seal = h * (portrait ? 0.334 : 0.375);
  const rank = wardRank(s.elapsed, s.deaths, s.best);
  p.text("Vigil complete", center, seal - 148 * k, 47 * k, bone, "center", 2.68 * k, w * 0.91);
  p.glow(center, seal, 182 * k, 157 * k, tint(jade, 0.142));
  p.art(p.wheel, center, seal, k * 213, k * 213, gold, s.time * 0.081);
  p.text(rank, center, seal, 79 * k, bone);
  p.icon("star", center, seal - 92 * k, 24 * k, jade);
  const y = seal + 142 * k;
  const width = portrait ? w * 0.86 : compact ? 496 : 734;
  rule(p, center, y - 21 * k, width);
  const values = [clock(s.elapsed), s.kills, s.best, s.deaths];
  ["Time", "Defeated", "Best chain", "Falls"].forEach((name, i) => {
    const x = center + (i - 1.5) * width * 0.25;
    p.text(String(values[i]), x, y + 14 * k, 34 * k, bone, "center", 0.5 * k, width * 0.218);
    p.text(name, x, y + 48 * k, 18 * k, gold, "center", 0.28 * k, width * 0.218);
  });
  primary(p, b, s.touch, s.time);
}

export function compose(p: Paint, v: View, s: HudState, buttons: Button[]) {
  if (!s.hud && !s.paused) return drawActions(p, v, s, buttons);
  if (s.paused || s.phase === "down" || s.phase === "victory") veil(p, v, s);
  if (s.paused) return pause(p, v, s, buttons);
  if (s.phase === "title") return title(p, v, s, buttons[0]);
  if (s.phase === "down") return fallen(p, v, s, buttons[0]);
  if (s.phase === "victory") return victory(p, v, s, buttons[0]);
  battle(p, v, s);
  drawActions(p, v, s, buttons);
}
