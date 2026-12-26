import type { Point, Rect } from "@crystal/2d";
import { bearing, itinerary, routeLength, stand } from "../survey/route.ts";
import { type Chart, clip, mapBox, project, windowOn } from "./chart.ts";
import { accent, aqua, black, full, honey, muted, night, type Pen, tint, white } from "./ink.ts";
import type { Button, Screen, View } from "./layout.ts";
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
  trace(p, c, screen);
  const plane = project(c, pos[0], pos[2]);
  for (const [i, t] of itinerary.entries()) {
    const a = project(c, t.target[0], t.target[2]);
    if (!inset(c.box, a, 2)) continue;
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
  const yy = y + (slim ? 239 : 411);
  p.line(a, yy, a + d, yy, tint(white, 0.22));
  details(p, a, yy + (slim ? 26 : 41), d, screen, relief);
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
    p.rect(x, y, w, h, action === "map" ? tint(white, 0.13) : tint(white, 0.065), 3);
    if (action === "map") p.mark("close", a, b, 18);
    else if (action === "home") p.mark("lock", a, b, 18, aqua);
    else {
      p.line(a - 7, b, a + 7, b, white, 1.7);
      if (action === "zoomIn") p.line(a, b - 7, a, b + 7, white, 1.7);
    }
  }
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
  itineraryList(p, c, v, state, relief);
  actions(p, targets);
  return c;
}
