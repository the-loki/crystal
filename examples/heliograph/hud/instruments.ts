import { instrument } from "../survey/instrument.ts";
import { itinerary } from "../survey/route.ts";
import { windowOn } from "./chart.ts";
import { holdingPad, instructions, onboard, readings, scanLine, scanProgress } from "./cockpit.ts";
import { fieldwork } from "./fieldwork.ts";
import { compass, guidance, location, target } from "./guidance.ts";
import { accent, aqua, black, full, honey, muted, night, type Pen, tint, white } from "./ink.ts";
import { type Button, headerY, type Screen, type View } from "./layout.ts";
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
export function flightHeader(p: Pen, v: View, state: Screen, buttons: Button[]) {
  const s = state.session;
  const y = headerY(v);
  const last = buttons.find((t) => t.action === "scope");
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
    if (t.action !== "pause" && t.action !== "map" && t.action !== "scope") continue;
    const x = t.x + 0.5 * t.width;
    p.disk(x, y, 19, tint(black, 0.57));
    p.mark(t.action, x, y, 19, white);
  }
}

function scanKey(p: Pen, state: Screen, x: number, y: number, width: number, height: number) {
  const ready = state.session.locked;
  const level = ready ? scanProgress(state) : 0;
  const ink = ready ? night : white;
  const tall = height > width;
  if (tall) {
    const line = y - 15;
    p.mark("lock", x, line, 20, ink);
    p.arc(x, line, 19, 2, tint(ink, 0.38));
    if (level > 0) p.arc(x, line, 19, 3, ink, -full * 0.25, full * level);
  }
  const label = level > 0 ? `${Math.floor(level * 100)}%` : ready ? "按住扫描" : "扫描";
  if (level > 0) p.code(label, x, tall ? y + 23 : y, 17, ink, "center");
  else p.label(label, x, tall ? y + 23 : y, width < 68 ? 12 : 15, ink, "center");
}
function pills(p: Pen, state: Screen, buttons: Button[]) {
  const { session: s, vehicle: f } = state;
  const inside = onboard(s);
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
    p.rect(x, y, w, h, lit ? accent : tint(black, inside ? 0.55 : 0.71), 5);
    p.stroke(x, y, w, h, tint(white, 0.39), 5, 1.15);
    if (inside && action === "scan") {
      scanKey(p, state, a, b, w, h);
      continue;
    }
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
  const level = scanProgress(screen);
  const x = v.w / 2,
    y = onboard(s) ? scanLine(v) : v.touch ? (v.portrait ? v.h - 226 : 93) : v.h - 101;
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
function prompt(p: Pen, v: View, screen: Screen) {
  const s = screen.session,
    j = s.journal;
  const i = j.selected;
  const manual = !s.director;
  const finished = j.seals[i];
  const help = v.touch ? "航图" : "M  航图";
  const order = [
    "按住扫描开始绕飞",
    v.touch ? "按住加力穿过门架" : "按住 Shift 加力穿门",
    holdingPad(s) ? "保持停稳" : v.touch ? "按住降键，停稳两秒" : "按住 Q 降落并停稳",
    "按住扫描采样",
    "海拔 71 至 86 米",
    "闸后停稳一秒",
    "追踪列车中段",
    "逐层悬停采光",
  ];
  const stages = { departure: "垂直起飞", cruise: "航线引导", align: "进近对准", hold: order[i] };
  const mode =
    i < 0
      ? "自由飞行"
      : finished
        ? "委托完成"
        : s.director
          ? stages[j.stage]
          : j.stage === "hold" && (i === 1 || i === 2 || i >= 4)
            ? order[i]
            : "手动飞行";
  const inside = onboard(s);
  const hold = i >= 0 && j.stage === "hold" && !finished;
  if (v.touch && hold && i >= 4) return;
  if (inside && v.touch && !hold && !finished) return;
  if (inside && !v.touch && !v.portrait && !hold) {
    const tracked = i >= 0 && !finished;
    const action = tracked ? (manual ? "领航" : "接管") : s.assist ? "避障开" : "避障关";
    return instructions(p, v, s, mode, tracked ? "F" : "G", action);
  }
  const x = v.w * 0.5;
  const y = inside
    ? hold || v.touch
      ? scanLine(v)
      : v.h - 38
    : v.touch
      ? v.portrait
        ? v.h - 225
        : 93
      : v.h - (v.portrait ? 115 : v.compact ? 36 : 46);
  const w = v.touch ? 222 : v.portrait ? 282 : 369;
  if (v.touch && s.locked) return;
  if (s.locked && v.portrait) return;
  if (!inside && v.touch && s.director && j.stage !== "hold") return;
  p.rect(x - w / 2, y - 19, w, 38, tint(black, 0.7), 3);
  const ink = finished ? aqua : s.director ? honey : white;
  if (v.touch) p.label(finished ? "委托完成　查看航图" : mode, x, y, 14, ink, "center", 0.66);
  else {
    const a = x - w / 2 + 20;
    p.disk(a, y, 3, ink);
    const hint = s.locked ? "传感器就绪" : mode;
    p.label(hint, a + 13, y, 14, white, "left", 0.66);
    if (!v.portrait && !finished && i >= 0) {
      keycap(p, "F", x + 4, y);
      p.label(manual ? "领航" : "接管", x + 25, y, 13, white);
    }
    p.label(help, x + w / 2 - 19, y, 14, aqua, "right", 0.5);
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
  const inside = onboard(s);
  if (s.locked) {
    if (!inside || !v.touch) scan(p, v, screen);
    if (inside) return;
  }
  if (free) return prompt(p, v, screen);
  const blocked = s.elapsed < s.blockedUntil && !s.locked && !free;
  if (v.touch) {
    if (blocked) p.label("尚未锁定", x, inside ? scanLine(v) : y, 14, honey, "center");
    return;
  }
  if (v.portrait && s.locked) return;
  const stop = itinerary[s.leg];
  const manual = !s.director;
  const missed = !s.locked && !free && s.node >= stop.path.length;
  const limit = missed && f.speed > stop.speed;
  const arrival = limit ? "减速接近" : missed ? "靠近站台" : "";
  const mode = blocked ? "尚未锁定" : arrival || (manual ? "手动飞行" : "航线引导");
  const key = limit && manual ? "S" : "F";
  const action = limit && manual ? "悬停" : manual ? "引导航线" : "接管";
  if (inside && !v.portrait) return instructions(p, v, s, mode, key, action);
  const side = v.compact || v.portrait ? 147 : 190;
  const yy = inside ? v.h - 38 : v.portrait ? y - 12 : y;
  p.rect(x - side, yy - 19, side * 2, 38, tint(black, 0.58), 3);
  p.disk(x - side + 18, yy, 3, manual ? honey : aqua);
  p.label(mode, x - side + 32, yy, 14, white, "left", 1);
  keycap(p, key, x - side + 126, yy);
  p.label(action, x - side + 147, yy, 13, white);
  const right = s.assist ? "避障开" : "避障关";
  keycap(p, "G", x + side - 79, yy);
  p.label(right, x + side - 59, yy, 13, white);
}
export function instruments(p: Pen, v: View, state: Screen, buttons: Button[], relief: Relief) {
  const inside = onboard(state.session);
  const fix = target(v, state, relief);
  const top = v.portrait ? 186 : v.compact ? 129 : 214;
  const base = v.touch ? 262 : v.compact ? 143 : 253;
  p.gradient(0, 0, v.w, top, tint(black, inside ? 0.63 : 0.89), tint(black, 0), "vertical");
  if (!inside) p.gradient(0, v.h - base, v.w, base, tint(black, 0), tint(black, 0.85), "vertical");
  radar(p, v, state, relief);
  location(p, v, state, fix);
  const cue = holdingPad(state.session) ? undefined : fix;
  compass(p, v, state, cue);
  const s = state.session;
  const info = s.phase === "roam" && instrument(s.journal, state.vehicle, state.position, s.locked);
  if (!info || !fieldwork(p, v, state, fix, info)) guidance(p, v, state, cue);
  if (inside) readings(p, v, state);
  else speedometer(p, v, state);
  flightHeader(p, v, state, buttons);
  legend(p, v, state);
  if (v.touch) pills(p, state, buttons);
  return fix;
}
