import { itinerary } from "../survey/route.ts";
import { windowOn } from "./chart.ts";
import { compass, guidance, location, target } from "./guidance.ts";
import { accent, aqua, black, full, honey, muted, night, type Pen, tint, white } from "./ink.ts";
import type { Button, Screen, View } from "./layout.ts";
import { plot } from "./map.ts";
import { keycap } from "./menus.ts";
import { chrono } from "./navigation.ts";
import type { Relief } from "./relief.ts";

function radar(p: Pen, v: View, state: Screen, relief: Relief) {
  if (v.touch || v.portrait) return;
  const side = v.compact ? 117 : 164;
  const x = v.compact ? 29 : v.edge,
    y = v.h - side - (v.compact ? 29 : 49);
  const c = windowOn(
    { x, y, width: side, height: side },
    state.position[0],
    state.position[2],
    state.vehicle.speed > 146 ? 3 : 4,
  );
  p.list.push(relief.base(c, 5));
  p.stroke(x, y, side, side, tint(white, 0.54), 5);
  for (let i = 1; i < 4; i++) {
    const a = i * side * 0.25;
    p.line(x + a, y, x + a, y + side, tint(white, 0.24), 0.85);
    p.line(x, y + a, x + side, y + a, tint(white, 0.24), 0.85);
  }
  const begin = p.list.length;
  plot(p, c, state, true);
  for (let i = begin; i < p.list.length; i++) p.list[i].clip = c.box;
  p.rect(x + 6, y + 6, 17, 19, tint(night, 0.82), 2);
  p.code("N", x + 14, y + 15, 11, white, "center");
  p.rect(x + side - 51, y + side - 24, 45, 18, tint(night, 0.82), 2);
  p.code(`${c.range / 1000} KM`, x + side - 28, y + side - 15, 11, white, "center");
}

function speedometer(p: Pen, v: View, state: Screen) {
  const { vehicle: f, position: pos } = state;
  const small = v.portrait || v.compact || v.touch;
  const x = v.w - (v.portrait ? 22 : v.compact ? 28 : v.edge);
  const y = v.h - (v.touch ? 174 : v.portrait ? 54 : v.compact ? 53 : 92);
  const z = v.portrait || v.touch ? (v.portrait ? 22 : 28) : x;
  const line = v.portrait || v.touch ? y : y - (small ? 52 : 86);
  const direction = z === x ? "right" : "left";
  const ink = f.clearance < 15 && !f.grounded && f.speed > 25 ? honey : aqua;
  p.code(
    `${Math.max(0, Math.round(f.speed * 3.6))}`,
    x - (small ? 48 : 63),
    y,
    small ? 34 : 57,
    white,
    "right",
    -0.023,
  );
  p.code("KM/H", x, y + (small ? 4 : 11), small ? 13 : 16, white, "right");
  const length = small ? 145 : 204;
  const step = length / 22;
  for (let i = 0; i < 22; i++) {
    const lit = i < f.throttle * 22 - 0.45;
    p.rect(
      x - length + i * step,
      y + (small ? 21 : 35),
      step - 2,
      small ? 4 : 7,
      lit ? (f.boost > 0.3 ? accent : aqua) : tint(white, 0.24),
    );
  }
  if (f.boost > 0.14) p.mark("boost", x - 22, y - (small ? 15 : 17), small ? 16 : 22, accent);
  if (v.touch || v.portrait) {
    p.code(`${Math.round(pos[1])} M`, z, line - 6, 20, white, direction);
    p.code(`AGL ${Math.round(f.clearance)}`, z, line + 17, 14, ink, direction);
  } else {
    p.label("海拔", z - length, line - 12, small ? 12 : 15, muted);
    p.label("离地", z - length, line + 13, small ? 12 : 15, muted);
    p.code(`${Math.round(pos[1])} M`, z, line - 12, small ? 15 : 22, white, direction);
    p.code(`${Math.round(f.clearance)} M`, z, line + 13, small ? 15 : 22, ink, direction);
  }
}
function timer(p: Pen, v: View, state: Screen, buttons: Button[]) {
  const s = state.session;
  const y = v.portrait || v.compact ? 39 : 48;
  const last = buttons.find((t) => t.action === "map");
  if (!v.portrait && last) {
    p.code(
      chrono(s.phase === "flight" ? s.elapsed : s.age),
      last.x - 23,
      y,
      v.compact ? 16 : 21,
      white,
      "right",
    );
  }
  for (const t of buttons) {
    if (t.action !== "pause" && t.action !== "map") continue;
    const x = t.x + 0.5 * t.width;
    p.disk(x, y, 19, tint(black, 0.57));
    p.mark(t.action, x, y, 19, white);
  }
}

function pills(p: Pen, state: Screen, buttons: Button[]) {
  const { session: s, vehicle: f } = state;
  for (const { action, x, y, width: w, height: h } of buttons) {
    if (action === "map" || action === "pause") continue;
    const a = x + w * 0.5,
      b = y + h * 0.5;
    const names = {
      left: "左",
      right: "右",
      up: "升",
      down: "降",
      thrust: "推进",
      brake: "悬停",
      boost: "加力",
      guide: "引导",
      recover: "复位",
      scan: "扫描",
    };
    const lit =
      (action === "scan" && s.locked) ||
      (action === "guide" && s.director) ||
      (action === "boost" && f.boost > 0.1) ||
      (action === "recover" && f.crashed) ||
      (action === "thrust" && s.axes.thrust > 0);
    if (!(action in names)) continue;
    const ink = lit ? black : white;
    p.rect(x, y, w, h, lit ? accent : tint(black, 0.71), 5);
    p.stroke(x, y, w, h, tint(white, 0.39), 5, 1.15);
    if (action === "thrust") p.mark("wing", a, b - 16, 23, ink);
    p.label(
      names[action as keyof typeof names],
      a,
      action === "thrust" ? b + 13 : b,
      w < 50 ? 13.5 : 16,
      ink,
      "center",
    );
  }
}
function scan(p: Pen, v: View, screen: Screen) {
  const { session: s } = screen;
  const level = screen.links[s.leg].signal;
  const x = v.w / 2,
    y = v.h - (v.touch ? 204 : 101);
  const width = v.touch ? 175 : 250;
  const height = v.touch ? 44 : 52;
  p.rect(
    x - width * 0.5,
    y - height / 2,
    width,
    height,
    level > 0.01 ? tint(black, 0.82) : accent,
    3,
  );
  const ink = level > 0.01 ? white : night;
  if (level > 0.01) {
    p.arc(x - width / 2 + 28, y, 14, 2, tint(muted, 0.37));
    p.arc(x - width / 2 + 28, y, 14, 3, aqua, -full * 0.25, full * level);
    p.label("扫描中", x - (v.touch ? 7 : 12), y, 16, white, "center", 1);
    p.code(`${Math.floor(level * 100)}%`, x + width / 2 - 17, y, 18, aqua, "right");
  } else {
    p.mark("lock", x - width / 2 + 29, y, 19, ink);
    p.label(v.touch ? "按住扫描键" : "按住扫描", x - (v.touch ? -12 : 13), y, 17, ink, "center", 1);
    if (!v.touch) keycap(p, "SPACE", x + 73, y, true);
  }
}
function legend(p: Pen, v: View, screen: Screen) {
  const { session: s, vehicle: f } = screen;
  const y = v.h - (v.touch ? 174 : v.portrait ? 90 : v.compact ? 36 : 46);
  const x = v.w * 0.5;
  const free = s.phase === "roam";
  if (f.crashed) {
    p.rect(x - 121, v.h * 0.35 - 24, 242, 48, tint(black, 0.85), 3);
    p.label(
      v.touch ? "飞行中断　按复位" : "飞行中断　按 R 复位",
      x,
      v.h * 0.35,
      18,
      honey,
      "center",
    );
    return;
  }
  if (s.locked) scan(p, v, screen);
  const blocked = s.elapsed < s.blockedUntil && !s.locked && !free;
  if (v.touch) {
    if (blocked) p.label("尚未锁定", x, y, 14, honey, "center");
    return;
  }
  if (v.portrait && s.locked) return;
  const stop = itinerary[s.leg];
  const manual = free || !s.director;
  const missed = !s.locked && !free && s.node >= stop.path.length;
  const limit = missed && f.speed > stop.speed;
  const arrival = limit ? "减速接近" : missed ? "靠近站台" : "";
  const mode = blocked
    ? "尚未锁定"
    : arrival || (free ? "自由飞行" : manual ? "手动飞行" : "航线引导");
  const key = free ? "M" : limit && manual ? "S" : "F";
  const action = free ? "航图" : limit && manual ? "悬停" : manual ? "引导航线" : "接管";
  const side = v.compact || v.portrait ? 147 : 190;
  const yy = v.portrait ? y - 12 : y;
  p.rect(x - side, yy - 19, side * 2, 38, tint(black, 0.58), 3);
  p.disk(x - side + 18, yy, 3, manual ? honey : aqua);
  p.label(mode, x - side + 32, yy, 14, white, "left", 1);
  keycap(p, key, x - side + 126, yy);
  p.label(action, x - side + 147, yy, 13, white);
  const right = free ? "离开" : s.assist ? "避障开" : "避障关";
  keycap(p, free ? "X" : "G", x + side - 79, yy);
  p.label(right, x + side - 59, yy, 13, white);
}
export function instruments(p: Pen, v: View, state: Screen, buttons: Button[], relief: Relief) {
  const fix = target(v, state, relief);
  const top = v.portrait ? 186 : v.compact ? 129 : 214;
  const base = v.touch ? 262 : v.compact ? 143 : 253;
  p.gradient(0, 0, v.w, top, tint(black, 0.89), tint(black, 0), "vertical");
  p.gradient(0, v.h - base, v.w, base, tint(black, 0), tint(black, 0.85), "vertical");
  radar(p, v, state, relief);
  location(p, v, state, fix);
  compass(p, v, state, fix);
  guidance(p, v, state, fix);
  speedometer(p, v, state);
  timer(p, v, state, buttons);
  legend(p, v, state);
  if (v.touch) pills(p, state, buttons);
  return fix;
}
