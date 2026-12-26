import { actions as drawActions } from "./actions.ts";
import { battle, clock, shrines } from "./battle.ts";
import { type Button, type HudState, results, type View, wardRank } from "./layout.ts";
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
  p.rect(0, 0, w, h, tint(ink, 0.658));
  p.glow(w / 2, h / 2, w * 0.53, h * 0.91, tint(ink, 0.88));
  const side = Math.min(w * 0.96, h * 0.92);
  p.art(p.wheel, w * 0.5, h * 0.466, side, side, tint(gold, 0.051), s.time * 0.015);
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

function backdrop(p: Paint, v: View, s: HudState) {
  const { w, h, portrait } = v;
  const { x, y, width, k } = results(v);
  if (portrait) {
    p.fade(0, 0, w, h * 0.394, tint(ink, 0.99), tint(ink, 0), "vertical");
    p.fade(0, h * 0.844, w, h * 0.156, tint(ink, 0), tint(ink, 0.89), "vertical");
    p.glow(x, y, w * 0.74, h * 0.194, tint(ink, 0.952));
  } else {
    p.fade(0, 0, w * 0.623, h, tint(ink, 0.935), tint(ink, 0));
    p.glow(x, y + h * 0.07, w * 0.347, h * 0.789, tint(ink, 0.94));
    p.art(p.wheel, x, y, width * 1.27, width * 1.27, tint(gold, 0.063), -s.time * 0.022);
  }
  return { x, y, width, k };
}

function fallen(p: Paint, v: View, s: HudState, b: Button) {
  const { x, y, width, k } = backdrop(p, v, s);
  const size = k * (v.portrait ? 127 : 197);
  const title = y - size * 0.758;
  p.text(
    "The veil falls",
    x,
    title,
    k * (v.portrait ? 39 : 54),
    bone,
    "center",
    2.13 * k,
    width * 0.945,
  );
  p.glow(x, y, size * 0.876, size * 0.812, tint(rose, 0.118));
  p.art(p.wheel, x, y, size, size, tint(rose, 0.883), -s.time * 0.091);
  p.icon("blade", x, y, size * 0.62, rose, Math.PI);
  p.icon("jewel", x, y - size * 0.049, size * 0.22, bone);
  const row = y + size * 0.604;
  rule(p, x, row, width * 0.82);
  p.ink(x, row + 42 * k, width * 1.26, 83 * k, tint(ink, 0.743));
  if (s.message)
    p.text(s.message, x, row + 23 * k, 24 * k, bone, "center", 0.64 * k, width * 0.908);
  p.text(
    `${shrines[s.stage]}   ·   ${clock(s.elapsed)}`,
    x,
    row + 61 * k,
    19 * k,
    gold,
    "center",
    1.17 * k,
    width * 0.84,
  );
  primary(p, b, s.touch, s.time);
}

function salute(p: Paint, v: View, s: HudState) {
  const { x, y, width, k } = backdrop(p, v, s);
  const size = (v.portrait ? 142 : 231) * k;
  const heading = y - (v.portrait ? 113 : 167) * k;
  p.text(
    "Vigil complete",
    x,
    heading,
    (v.portrait ? 42 : 53) * k,
    bone,
    "center",
    2.76 * k,
    width * 0.953,
  );
  const rank = wardRank(s.elapsed, s.deaths, s.best);
  const age = s.salute?.age ?? 2;
  const progress = Math.min(1, age * 0.831);
  const turn = (1 - progress) ** 3;
  const stamp = Math.exp(-((age - 1.23) ** 2) * 37);
  const rim = size * (1.01 - 0.139 * turn + 0.051 * stamp);
  p.glow(x, y, rim * 0.83, rim * 0.772, tint(jade, 0.156 + 0.23 * stamp));
  p.arc(x, y, size * 0.29, size * 0.288, tint(ink, 0.757));
  p.art(p.wheel, x, y, rim, rim, gold, turn * 2.87 + s.time * 0.086);
  p.arc(x, y, rim * 0.46, 1.64 * k, jade, progress, tint(gold, 0.62));
  for (const side of [-1, 1]) {
    const end = side * width * 0.413;
    p.line(x + side * rim * 0.542, y, x + end, y, tint(gold, 0.696), 0.9);
    p.diamond(x + end, y, 3.83 * k, gold);
    p.diamond(x + end * 0.939, y, 2.4 * k, jade);
  }
  p.icon("star", x, y - rim * 0.46, rim * (0.126 + 0.067 * stamp), jade);
  p.icon("jewel", x, y + rim * 0.46, rim * 0.116, jade);
  p.text(rank, x, y - size * 0.009, size * (0.381 - 0.074 * turn + 0.043 * stamp), bone);
  return { x, y, width, k };
}

function victory(p: Paint, v: View, s: HudState, b: Button) {
  const { x, y, width, k } = salute(p, v, s);
  const row = y + (v.portrait ? 101 : 164) * k;
  const age = s.salute?.age ?? 2;
  p.ink(x, row + 15 * k, width * 1.243, 87 * k, tint(ink, 0.61));
  rule(p, x, row - (v.portrait ? 17 : 27) * k, width * 0.932);
  const values = [clock(s.elapsed), s.kills, s.salute?.parries ?? 0, s.best, s.deaths];
  ["Time", "Defeated", "Parries", "Best chain", "Falls"].forEach((name, i) => {
    const cell = x + (i - 2) * width * 0.2;
    const t = 1 - Math.min(1, Math.max(0, (age - 0.067 - i * 0.072) * 2.86));
    const rise = (v.portrait ? 4 : 11) * k * t * t;
    p.text(
      String(values[i]),
      cell,
      row + 6 * k + rise,
      35 * k,
      tint(bone, 1 - t),
      "center",
      0.53 * k,
      width * 0.176,
    );
    p.text(
      name,
      cell,
      row + 39 * k + rise,
      19.4 * k,
      tint(gold, 1 - t),
      "center",
      0.26 * k,
      width * 0.185,
    );
  });
  primary(p, b, s.touch, s.time);
}

export function compose(p: Paint, v: View, s: HudState, buttons: Button[]) {
  if (!s.hud && !s.paused) return drawActions(p, v, s, buttons);
  if (s.paused) return pause(p, v, s, buttons);
  if (s.phase === "title") return title(p, v, s, buttons[0]);
  if (s.phase === "down") return fallen(p, v, s, buttons[0]);
  if (s.phase === "victory") return victory(p, v, s, buttons[0]);
  battle(p, v, s);
  drawActions(p, v, s, buttons);
}
