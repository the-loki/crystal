import type { Point, Rect } from "@crystal/2d";
import { bearing, itinerary, routeLength, stand } from "../survey/route.ts";
import { contracts } from "../survey/trials.ts";
import { type Chart, clip, mapBox, project, windowOn } from "./chart.ts";
import { accent, aqua, black, full, honey, muted, night, type Pen, tint, white } from "./ink.ts";
import type { Button, Screen, View } from "./layout.ts";
import { keycap } from "./menus.ts";
import type { Relief } from "./relief.ts";

function graphPaper(p: Pen, { box: { x, y, width: w }, range }: Chart) {
  const step = w / 8;
  for (let i = 0; i < 8; i++) {
    const u = x + i * step,
      v = y + i * step;
    if (i) {
      p.line(u, y, u, y + w, tint(white, i === 4 ? 0.31 : 0.17), 0.74);
      p.line(x, v, x + w, v, tint(white, i === 4 ? 0.31 : 0.17), 0.74);
    }
    if (w > 395) {
      p.code(String.fromCharCode(65 + i), u + step * 0.5, y - 12, 10, muted, "center");
      p.code(String(i + 1), x - 12, v + step * 0.5, 10, muted, "center");
    }
    p.line(u, y + w, u, y + w - 5, tint(white, 0.74));
  }
  p.stroke(x, y, w, w, tint(white, 0.34));
  const yy = y + w - 17;
  p.rect(x + 8, yy - 13, step + 77, 22, tint(night, 0.89), 2);
  p.line(x + 19, yy, x + 19 + step, yy, white, 1.4);
  for (let i = 0; i < 3; i++)
    p.line(x + 19 + (i * step) / 2, yy - 5, x + 19 + (i * step) / 2, yy, white);
  p.code(range >= 8000 ? `${range / 8000} KM` : `${range / 8} M`, x + step + 28, yy - 2, 11, white);
  const a = x + w - 25;
  p.disk(a, y + 26, 16, tint(night, 0.77));
  p.mark("wing", a, y + 20, 12, honey);
  p.code("N", a, y + 32, 11, white, "center");
}
const inset = ({ x, y, width, height }: Rect, t: Point, r = 0) =>
  t.x >= x + r && t.x <= x + width - r && t.y >= y + r && t.y <= y + height - r;
function trace(p: Pen, c: Chart, screen: Screen) {
  const { session: s, links } = screen;
  let last = project(c, stand[0], stand[2]);
  for (const [leg, stop] of itinerary.entries()) {
    const active = leg === s.leg && s.phase !== "roam";
    for (const [i, [x, , z]] of [...stop.path, stop.target].entries()) {
      const next = project(c, x, z);
      const segment = clip(c.box, last, next);
      if (segment) {
        const done = links[leg].signal === 1 || (active && i < s.node);
        const color = done ? aqua : active ? accent : tint(white, 0.65);
        const size = done || active ? 2.35 : 1.37;
        p.line(...segment, tint(black, 0.63), size + 2);
        p.line(...segment, color, size);
        if (c.box.width > 480 && inset(c.box, next, 5)) {
          p.disk(next.x, next.y, 2.8, night);
          p.disk(next.x, next.y, 1.68, color);
        }
      }
      last = next;
    }
  }
}
export function plot(p: Pen, c: Chart, screen: Screen, mini = false) {
  const { session: s, links, position: pos, vehicle } = screen;
  const explore = s.phase === "roam";
  if (!explore) trace(p, c, screen);
  const plane = project(c, pos[0], pos[2]);
  if (explore)
    for (const [i, t] of contracts.entries()) {
      const at = i === s.journal.selected && s.journal.subject ? s.journal.subject : t.position;
      const to = project(c, at[0], at[2]);
      const color = s.journal.seals[i] ? aqua : i === s.journal.selected ? accent : honey;
      if (s.journal.selected === i) {
        const path = clip(c.box, plane, to);
        if (path) p.line(...path, color, 1.5);
      }
      if (!inset(c.box, to)) continue;
      const r = mini ? 5 : 12;
      p.disk(to.x, to.y, r + 2, night);
      p.disk(to.x, to.y, r, color);
      if (s.journal.seals[i]) p.mark("check", to.x, to.y, r * 1.38, night);
      else if (!mini) p.code(String(i + 1), to.x, to.y, 14, black, "center");
      if (!mini && i === s.journal.selected) p.arc(to.x, to.y, r + 6, 1, color, 0, full, 12, 0.47);
    }
  for (const [i, t] of itinerary.entries()) {
    const a = project(c, t.target[0], t.target[2]);
    if (!inset(c.box, a, 2)) continue;
    if (explore) {
      if (!mini) p.mark("pin", a.x, a.y, 14, tint(white, 0.58));
      continue;
    }
    const done = links[i].signal === 1,
      active = i === s.leg && s.phase !== "roam";
    const color = done ? aqua : active ? accent : white;
    const r = mini ? 6 : c.box.width < 440 ? 10 : 13;
    if (!mini) {
      if (active) p.arc(a.x, a.y, r + 6, 1.5, honey, 0, full, 14, 0.45);
      const xx = a.x > c.box.x + c.box.width * 0.74 ? a.x - r - 41 : a.x + r + 3;
      const yy = a.y > c.box.y + 24 ? a.y - r + 2 : a.y + r;
      p.rect(xx, yy - 10, 38, 20, tint(black, 0.9), 2);
      p.code(t.code, xx + 19, yy, 13, active ? honey : color, "center");
    }
    p.disk(a.x, a.y, r + 2, black);
    p.disk(a.x, a.y, r, color);
    if (done) p.mark("check", a.x, a.y, 1.5 * r, night);
    else if (!mini) p.code(String(i + 1), a.x, a.y, r + 1, black, "center");
  }
  if (s.marker) {
    const a = project(c, s.marker.x, s.marker.z);
    const line = clip(c.box, a, plane);
    if (line) p.line(...line, tint(aqua, 0.9), 1.4);
    if (inset(c.box, a)) {
      p.disk(a.x, a.y, mini ? 6 : 10, night);
      p.mark("pin", a.x, a.y, mini ? 15 : 25, aqua);
    }
  }
  if (inset(c.box, plane)) {
    const { x, y } = plane;
    const r = mini ? 9 : 16;
    p.disk(x, y, r + 1, black);
    p.mark("craft", x, y, r * 1.53, white, vehicle.heading);
    p.arc(x, y, r + 1, 1.6, aqua, vehicle.heading - 1.95, 0.76);
  }
}
function details(p: Pen, x: number, y: number, w: number, s: Screen, relief: Relief) {
  const {
    session: { marker },
    position: pos,
  } = s;
  const { x: a, z: b } = marker ?? { x: pos[0], z: pos[2] };
  const altitude = Math.max(0, relief.at(a, b));
  p.mark(marker ? "pin" : "craft", x + 11, y, 18, aqua);
  p.label(marker ? "标记点" : "当前位置", x + 31, y, 14, aqua, "left", 1);
  p.code(`${Math.round(a)}   ${Math.round(b)}`, x + w, y, 16, white, "right");
  p.label("地面高程", x + 31, y + 30, 14, muted);
  p.code(`${Math.round(altitude)} M`, x + w, y + 30, 16, white, "right");
  if (marker) {
    const course = Math.round((bearing(pos, [a, altitude, b]) * 360) / full + 360) % 360;
    const km = Math.hypot(a - pos[0], b - pos[2]) / 1000;
    p.code(
      `${course.toString().padStart(3, "0")}°    ${km.toFixed(2)} KM`,
      x + w,
      y + 61,
      16,
      aqua,
      "right",
    );
    p.label("航向与距离", x + 31, y + 61, 14, muted);
  } else p.label("点击地形放置航标", x + 31, y + 61, 14, muted);
}
function itineraryList(p: Pen, { box }: Chart, v: View, screen: Screen, relief: Relief) {
  const { x, y, width: w } = box;
  if (v.portrait) {
    const x = (v.w - 383) * 0.5;
    details(p, x, y + w + 34, 383, screen, relief);
    if (screen.session.phase === "dock" || screen.session.phase === "report") return;
    const yy = y + w + 137;
    p.code("HR-07", x, yy, 13, honey);
    p.label("飞行中保持航向，点击上方的准星复位航图", x + 64, yy, 13, muted);
    return;
  }
  const slim = v.compact || w < 564;
  const a = x + w + (slim ? 36 : 65),
    d = slim ? 296 : 359,
    pitch = slim ? 31 : 54;
  p.code(`0${screen.session.leg + 1}   /   06`, a, y + 10, 13, accent);
  p.label("观测航线", a + 116, y + 10, slim ? 15 : 20, white, "left", 2);
  for (const [i, t] of itinerary.entries()) {
    const line = y + (slim ? 48 : 80) + i * pitch;
    const active = screen.session.leg === i;
    const done = screen.links[i].signal === 1;
    const color = done ? aqua : active ? honey : muted;
    if (active) p.rect(a - 8, line - pitch * 0.46, d + 16, pitch * 0.92, tint(accent, 0.12), 2);
    p.disk(a + 9, line, slim ? 8 : 11, color);
    if (done) p.mark("check", a + 9, line, 14, night);
    else p.code(String(i + 1), a + 9, line, slim ? 11 : 13, night, "center");
    p.code(t.code, a + (slim ? 30 : 42), line, slim ? 14 : 16, color);
    p.label(
      t.title,
      a + (slim ? 76 : 104),
      line,
      slim ? 14 : 17,
      active ? white : muted,
      "left",
      1,
    );
    const km = routeLength(i) * 0.001;
    p.code(`${km.toFixed(1)} KM`, a + d, line, slim ? 13 : 15, white, "right");
  }
  const yy = y + (slim ? 224 : 411);
  p.line(a, yy, a + d, yy, tint(white, 0.22));
  details(p, a, yy + (slim ? 26 : 41), d, screen, relief);
  if (screen.session.phase === "dock" || screen.session.phase === "report") return;
  if (w > (slim ? 380 : 612)) {
    p.mark("map", a + 10, y + w - 28, 16, muted);
    p.label(
      v.touch ? "触点定位　准星复位" : "滚轮缩放　Home 复位　M 返回",
      a + 37,
      y + w - 28,
      14,
      muted,
    );
  }
}
function actions(p: Pen, targets: Button[]) {
  for (const { action, x, y, width: w, height: h } of targets) {
    const a = x + w * 0.5,
      b = y + h * 0.5;
    if (action === "roam") {
      p.rect(x, y, w, h, tint(aqua, 0.11), 3);
      p.mark("wing", x + 25, b, 18, aqua);
      p.label("自由飞行委托", x + 47, b, 16, aqua, "left", 1.82);
      p.mark("forward", x + w - 24, b, 18, aqua);
      continue;
    }
    if (y > 58) continue;
    p.rect(x, y, w, h, action === "map" ? tint(white, 0.13) : tint(white, 0.065), 3);
    if (action === "map") p.mark("close", a, b, 18);
    else if (action === "home") p.mark("lock", a, b, 18, aqua);
    else {
      p.line(a - 7, b, a + 7, b, white, 1.7);
      if (action === "zoomIn") p.line(a, b - 7, a, b + 7, white, 1.7);
    }
  }
}
function jobs(p: Pen, v: View, screen: Screen, targets: Button[], relief: Relief) {
  const { journal: j } = screen.session;
  const first = targets.find((t) => t.action === contracts[j.page * 4].id);
  const toggle = targets.find((t) => t.action === "jobs");
  if (!first || !toggle) return;
  const { x, width: w } = first;
  const slim = first.height < 58;
  const titleY = toggle.y + toggle.height / 2;
  p.label(j.page ? "进阶委托" : "飞行委托", x, titleY, slim ? 16 : 23, white, "left", 1);
  p.rect(toggle.x, toggle.y, toggle.width, toggle.height, tint(aqua, 0.09), 3);
  p.stroke(toggle.x, toggle.y, toggle.width, toggle.height, tint(aqua, 0.48), 3);
  p.label(j.page ? "基础 1–4" : "进阶 5–8", toggle.x + 14, titleY, 15, aqua, "left", 0.5);
  if (v.touch)
    p.mark("forward", toggle.x + toggle.width - 18, titleY, 14, aqua, j.page ? Math.PI : 0);
  else keycap(p, screen.pad ? "RB" : "Z", toggle.x + toggle.width - 22, titleY);
  p.code(
    `${j.seals.filter(Boolean).length} / ${j.seals.length}`,
    toggle.x - 22,
    titleY,
    15,
    aqua,
    "right",
  );
  for (const [i, c] of contracts.entries()) {
    const row = targets.find((t) => t.action === c.id);
    if (!row) continue;
    const { x, y, width: w, height: h } = row;
    const active = i === j.selected,
      done = j.seals[i];
    const ink = done ? aqua : active ? accent : honey;
    p.rect(x, y, w, h, tint(active ? accent : white, active ? 0.144 : 0.052), 3);
    const a = x + 22,
      b = y + h / 2;
    p.disk(a, b, 11, ink);
    if (done) p.mark("check", a, b, 15, night);
    else p.code(String(i + 1), a, b, 13, black, "center");
    p.label(c.title, x + 46, b - (slim ? 0 : 13), slim ? 15 : 18, white, "left", 1.25);
    if (screen.pad) keycap(p, "ABXY"[i % 4], x + w - 21, b);
    else p.mark("forward", x + w - 21, b, 15, ink);
    if (!v.portrait) {
      const km =
        Math.hypot(screen.position[0] - c.approach[0], screen.position[2] - c.approach[2]) / 1000;
      p.code(`${km.toFixed(1)} KM`, x + w - 38, b - (slim ? 0 : 13), 14, ink, "right");
    }
    if (!slim) p.label(c.prompt, x + 46, b + 14, 14, muted);
  }
  const end = targets[targets.length - 1];
  const below = end.y + end.height;
  const room = v.h - below;
  p.label(
    screen.pad ? "LB / RB 翻页　View 返回驾驶" : "选择委托后，领航会带你飞到起点。",
    x,
    below + 24,
    14,
    muted,
  );
  if (room > 140) details(p, x, below + 66, v.portrait ? 383 : w, screen, relief);
}
export function atlas(p: Pen, v: View, state: Screen, targets: Button[], relief: Relief) {
  const { marker, zoom } = state.session;
  const {
    position: [x, , z],
  } = state;
  const c = windowOn(mapBox(v), marker?.x ?? x, marker?.z ?? z, zoom);
  p.rect(0, 0, v.w, v.h, tint(night, 0.971), 0, 0, 0);
  p.list.push(relief.base(c));
  graphPaper(p, c);
  plot(p, c, state);
  const left = v.portrait ? 22 : c.box.x;
  p.mark("map", left + 10, 35, 22, honey);
  p.label("荒原航图", left + 36, 34, 18, white, "left", 2);
  p.code(`×${2 ** zoom}`, left + 132, 35, 15, aqua);
  if (!v.portrait) p.code("MERIDIAN    /    HR-07", left + 195, 35, 13, muted, "left", 0.14);
  if (state.session.phase === "roam") jobs(p, v, state, targets, relief);
  else itineraryList(p, c, v, state, relief);
  actions(p, targets);
  return c;
}
