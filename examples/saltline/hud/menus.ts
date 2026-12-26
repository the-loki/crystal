import { gates, liveries } from "../field.ts";
import { type HudState, resultLayout, type Target, type Viewport } from "./layout.ts";
import { type Color, clear, cloud, ink, ivory, lime, navy, type Pen, tint } from "./pen.ts";
import { clock } from "./telemetry.ts";

const legends = [
  ["WASD / ARROWS", "Drive", 141, 201],
  ["SPACE", "Boost", 70, 129],
  ["SHIFT", "Handbrake", 63, 163],
  ["C", "Camera", 29, 104],
  ["R", "Recover", 29, 107],
  ["X", "Restart", 29, 98],
  ["M", "Assist", 29, 84],
  ["H", "HUD", 29, 74],
  ["ESC", "Pause", 47, 102],
] as const;
function key(p: Pen, x: number, y: number, width: number, label: string, k: number) {
  p.list.push({
    x,
    y: y - 13 * k,
    width: width * k,
    height: 26 * k,
    color: tint(navy, 0.57),
    stroke: tint(ivory, 0.68),
    strokeWidth: 1.1 * k,
    radius: 4 * k,
  });
  p.text(label, x + width * k * 0.5, y, 14.3 * k, ivory, "center", 0.43, 0, (width - 6) * k);
}
function guide(p: Pen, { w, h, x, compact, portrait }: Viewport) {
  const rows = portrait ? 3 : compact ? 2 : 1;
  const k = portrait ? 0.64 : compact ? 0.83 : 1;
  const first = h - (portrait ? 81 : compact ? 57 : 45);
  for (let i = 0; i < rows; i++) {
    const n = portrait ? 3 : compact ? (i === 0 ? 4 : 5) : 9;
    const begin = portrait ? 3 * i : compact && i ? 4 : 0;
    const row = legends.slice(begin, begin + n);
    const used = row.reduce((sum, a) => sum + a[3] * k, 0);
    let left = x;
    const gap = Math.max(1, Math.min((w - 2 * x - used) / (n - 1), 40 * k));
    for (const [button, action, size, space] of row) {
      const y = first + i * 32 * k;
      key(p, left, y, size, button, k);
      p.text(action, left + (size + 9) * k, y, 16 * k, ivory);
      left += space * k + gap;
    }
  }
}

export function callToAction(
  p: Pen,
  area: Target,
  label: string,
  key: string,
  touch: boolean,
  time: number,
) {
  const { x, y, width: w, height: h } = area,
    k = h / 70;
  const mid = y + h / 2,
    slip = h * 0.102;
  p.slash(x + slip, y + 5 * k, w - 2 * slip, h, tint(ink, 0.43));
  p.slash(x + slip, y, w - 2 * slip, h, lime);
  if (touch)
    p.mark(area.action === "restart" ? "retry" : "play", x + h * 0.58, mid, h * 0.46, navy);
  else {
    p.slash(x + h * 0.277, y + h * 0.187, h * 0.638, h * 0.626, navy);
    p.text(
      key,
      x + h * 0.596,
      mid,
      key.length === 1 ? h * 0.354 : h * 0.221,
      lime,
      "center",
      0,
      0.155,
    );
  }
  p.text(label, x + h * 1.097, mid, h * 0.343, navy, "left", 0.15, 0.179, w - h * 1.989);
  p.mark("double", x + w - h * 0.517 + Math.sin(time * 3) * k * 2, mid, h * 0.346, navy);
}

function shade(p: Pen, { w, h, compact, portrait }: Viewport, touch: boolean, heavy = false) {
  if (portrait) {
    p.fade(0, 0, w, h * 0.463, tint(ink, 0.975), clear, "vertical");
    p.fade(0, h * 0.54, w, h * 0.46, clear, tint(ink, 0.965), "vertical");
    if (heavy) p.rect(0, 0, w, h, tint(ink, 0.817));
  } else {
    p.fade(0, 0, w * (heavy ? 0.838 : 0.681), h, tint(ink, heavy ? 0.994 : 0.941));
    p.fade(0, 0, w * (heavy ? 0.678 : 0.534), h, tint(navy, heavy ? 0.724 : 0.533));
    p.fade(
      0,
      h * 0.74,
      w,
      h * 0.26,
      clear,
      tint(ink, touch ? 0.469 : compact ? 0.986 : 0.954),
      "vertical",
    );
  }
}

function stripe(p: Pen, x: number, y: number, size: number, color: Color) {
  p.slash(x, y - size * 0.5, size * 0.298, size, color, 0.41);
  p.slash(x + size * 0.544, y - size * 0.5, size * 0.523, size, color, 0.41);
  p.slash(x + size * 1.307, y - size * 0.5, size * 0.524, size, color, 0.41);
}
function intro(p: Pen, v: Viewport) {
  const { w, h, x, portrait, compact } = v;
  const title = portrait
    ? w - 2 * x
    : compact
      ? Math.min(w * 0.416, 374)
      : Math.min(w * 0.426, 748);
  const k = title / 610;
  const y = portrait ? h * 0.125 : h * 0.342;
  const anchor = x + 8 * k;
  stripe(p, anchor + 4 * k, y - 34 * k, 22 * k, lime);
  p.text("COASTAL SPRINT", anchor + 63 * k, y - 34 * k, 20 * k, ivory, "left", 3.76, 0.13);
  p.brand(x, y, title);
  p.text("Windward Coast", anchor, y + 130 * k, 28 * k, ivory, "left", 0.17, 0.079);
  p.slash(anchor + 242 * k, y + 118 * k, 2 * k, 24 * k, tint(cloud, 0.63));
  p.text("1.84 KM", anchor + 265 * k, y + 130 * k, 19 * k, lime, "left", 1.6, 0.09);
  p.text("5 DRIVERS", anchor + 376 * k, y + 130 * k, 19 * k, ivory, "left", 1.6, 0.09);
}
export function showcase(p: Pen, v: Viewport, state: HudState, cta: Target) {
  shade(p, v, state.touch);
  intro(p, v);
  callToAction(p, cta, "START RACE", "W", state.touch, state.time);
  if (!state.touch) guide(p, v);
}

export function pauseMenu(p: Pen, v: Viewport, state: HudState, buttons: Target[]) {
  shade(p, v, state.touch, true);
  const { x, h, compact } = v;
  const y = h * 0.252,
    k = compact ? 0.723 : 1;
  p.brand(x, y - 81 * k, 208 * k, lime);
  p.text("PAUSED", x, y, 87 * k, ivory, "left", -0.493, 0.187);
  p.text(
    state.session.assisted ? "Steering assist on" : "Steering assist off",
    x,
    y + 65 * k,
    22 * k,
    cloud,
  );
  callToAction(p, buttons[0], "RESUME", "ESC", state.touch, state.time);
  for (const b of buttons.slice(1)) {
    const labels: Partial<Record<Target["action"], string>> = {
      restart: "Restart",
      camera: "Camera",
      recover: "Recover",
      assist: "Assist",
      hud: "HUD",
    };
    const label = labels[b.action] ?? b.action;
    p.rect(b.x, b.y, b.width, b.height, tint(navy, 0.93), 4);
    p.text(
      label,
      b.x + b.width / 2,
      b.y + b.height / 2,
      16 * k,
      ivory,
      "center",
      0,
      0,
      b.width - 5,
    );
  }
  if (!state.touch && !v.compact) guide(p, v);
}

const ordinal = ["", "ST", "ND", "RD", "TH", "TH"];
function resultsHeading(p: Pen, s: HudState, x: number, y: number, k: number) {
  const player = s.drivers[0];
  p.digits(player.place, x, y + 63 * k, 107 * k, lime);
  p.text(ordinal[player.place], x + 87 * k, y + 27 * k, 32 * k, lime, "left", 0.4, 0.179);
  p.text(
    player.place === 1 ? "VICTORY" : "FINISH",
    x + 163 * k,
    y + 24 * k,
    32 * k,
    ivory,
    "left",
    2.3,
    0.148,
  );
  p.digits(
    clock(player.done || s.session.elapsed + player.penalty),
    x + 153 * k,
    y + 82 * k,
    48 * k,
    ivory,
    "left",
    0.977,
  );
}
function rankings(p: Pen, s: HudState, x: number, y: number, k: number, opacity: number) {
  const width = 505 * k;
  const drivers = s.drivers.slice().sort((a, b) => a.place - b.place);
  for (const [i, d] of drivers.entries()) {
    const mid = y + i * 48 * k;
    const me = d.index === 0;
    const color = tint(me ? navy : ivory, opacity);
    if (me) p.slash(x, mid - 21 * k, width, 42 * k, tint(lime, opacity));
    else p.rect(x, mid + 22 * k, width, 1.1 * k, tint(cloud, 0.219 * opacity));
    p.digits(d.place, x + 15 * k, mid, 23 * k, color);
    p.slash(x + 56 * k, mid - 12 * k, 8 * k, 24 * k, [...liveries[d.index].paint, opacity]);
    p.text(liveries[d.index].name, x + 84 * k, mid, 21 * k, color, "left", 1, 0.154);
    if (me) p.text("YOU", x + 211 * k, mid, 15 * k, tint(navy, opacity), "left", 1.6);
    if (d.done) p.digits(clock(d.done), x + 484 * k, mid, 23 * k, color, "right", 0.969);
    else p.text("RACING", x + 484 * k, mid, 15 * k, tint(cloud, opacity), "right", 2);
  }
}

function stats(p: Pen, s: HudState, x: number, y: number, k: number, opacity: number) {
  const player = s.drivers[0];
  const values = [
    ["TOP  KM/H", Math.round(player.peak * 3.6)],
    ["GATES", `${player.gates}/${gates.length}`],
    ["PENALTY", `+${player.penalty.toFixed(1)}`],
  ] as const;
  for (const [i, [label, value]] of values.entries()) {
    const left = x + i * 183 * k;
    p.text(label, left, y, 16 * k, tint(cloud, opacity), "left", 1.4);
    p.digits(value, left, y + 34 * k, 27 * k, tint(ivory, opacity));
  }
}
export function finish(p: Pen, v: Viewport, state: HudState, cta: Target) {
  const {
    left,
    top,
    scale: k,
    sheet,
    reveal,
    opacity,
  } = resultLayout(v, cta, state.session.summary);
  if (v.portrait) {
    const base = top + (102 + 324 * Math.min(1, reveal * 2.73)) * k;
    p.rect(0, 0, v.w, base, tint(ink, 0.891));
    p.fade(0, base, v.w, 103 * k, tint(ink, 0.891), clear, "vertical");
    p.fade(0, v.h - 131, v.w, 131, clear, tint(ink, 0.961), "vertical");
  } else {
    p.fade(0, 0, v.w * (0.681 + 0.114 * reveal), v.h, tint(ink, 0.941 + 0.053 * reveal));
    p.fade(0, 0, v.w * (0.534 + 0.091 * reveal), v.h, tint(navy, 0.533 + 0.191 * reveal));
    p.fade(
      0,
      v.h * 0.74,
      v.w,
      v.h * 0.26,
      clear,
      tint(ink, state.touch ? 0.469 : 0.921),
      "vertical",
    );
  }
  resultsHeading(p, state, left, top, k);
  if (opacity > 0) {
    rankings(p, state, sheet, top + 171 * k, k, opacity);
    stats(p, state, sheet, top + 418 * k, k, opacity);
  }
  callToAction(p, cta, "RACE AGAIN", "X", state.touch, state.time);
}
