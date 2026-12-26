import { gates, liveries, sectors } from "../field.ts";
import { courseLength } from "../road.ts";
import type { HudState, Viewport } from "./layout.ts";
import { point } from "./marks.ts";
import { clear, cloud, fire, ink, ivory, lime, navy, type Pen, tint } from "./pen.ts";
import { clock, proximity, readings } from "./telemetry.ts";

export function map(p: Pen, v: Viewport, s: HudState) {
  const height = v.compact ? (v.portrait ? 131 : 126) : 245;
  const width = (height * 364) / 664;
  const x = v.compact ? 23 : 53,
    y = v.h - height - (s.touch ? 174 : v.compact ? 24 : 47);
  const k = v.compact ? 0.681 : 1;
  p.fade(
    x - width * 0.633,
    y - 60 * k,
    width * 2.178,
    height + 120 * k,
    tint(ink, 0.708),
    clear,
    "radial",
  );
  p.list.push({ x, y, width, height, texture: p.route });
  const finish = point(courseLength);
  const fx = x + finish.u * width,
    fy = y + finish.v * height;
  p.disk(fx, fy, 15 * k, navy);
  p.mark("flag", fx, fy, 20 * k, ivory);
  for (const [station] of gates) {
    const { u, v } = point(station);
    p.disk(x + u * width, y + v * height, 3.6 * k, station > s.drivers[0].distance ? fire : cloud);
  }
  for (const r of s.drivers) {
    if (!r.index) continue;
    const { u, v } = point(r.distance);
    const px = x + u * width - r.lane * k * 2.512,
      py = y + v * height;
    p.disk(px, py, 6.8 * k, ink);
    p.disk(px, py, 4.8 * k, [...liveries[r.index].paint, 1]);
  }
  const d = s.drivers[0],
    pos = point(d.distance);
  const px = x + pos.u * width,
    py = y + pos.v * height;
  p.mark("pointer", px, py, 32 * k, ink, -d.heading);
  p.mark("pointer", px, py, 23 * k, lime, -d.heading);
}

function progress(p: Pen, x: number, y: number, w: number, k: number, d: number) {
  const length = Math.min(1, Math.max(0, d / courseLength));
  p.rect(x, y, w, 4 * k, tint(cloud, 0.533));
  p.rect(x, y, w * length, 4 * k, lime);
  for (const section of sectors) {
    const station = x + (w * section) / courseLength;
    p.slash(station - 2 * k, y - 2 * k, 4 * k, 8 * k, d >= section ? lime : ivory);
  }
  p.slash(x + w * length - 3 * k, y - 3 * k, 6 * k, 10 * k, lime);
}

function place(p: Pen, v: Viewport, state: HudState) {
  const { w, compact, portrait } = v,
    k = compact ? (portrait ? 0.716 : 0.751) : 1;
  const x = compact ? 19 : v.x,
    y = compact ? 37 : 64;
  const me = state.drivers[0];
  p.fade(0, 0, w, compact ? 146 : 252, tint(ink, 0.918), clear, "vertical");
  p.digits(me.place, x, y, 58 * k, lime);
  p.digits("/", x + 42 * k, y + 6 * k, 41 * k, tint(ivory, 0.621));
  p.digits(state.drivers.length, x + 72 * k, y + 11 * k, 31 * k, ivory);
  p.text("POSITION", x, y + 49 * k, 14.3 * k, ivory, "left", 2.38, 0.098);
  if (!portrait) {
    p.slash(x + 128 * k, y - 29 * k, 1.4 * k, 83 * k, tint(cloud, 0.58));
    const at = x + 151 * k;
    const section = Math.min(sectors.length, state.session.splits.length + 1);
    p.text(`SECTOR  0${section} / 04`, at, y - 13 * k, 17 * k, ivory, "left", 1.86, 0.115);
    progress(p, at, y + 12 * k, 187 * k, k, me.distance);
    p.text(
      state.session.assisted ? "ASSIST ON" : "MANUAL",
      at,
      y + 46 * k,
      13 * k,
      cloud,
      "left",
      1.51,
    );
  } else progress(p, x, 94, w - x * 2, 1, me.distance);
}
export function timing(p: Pen, v: Viewport, state: HudState) {
  place(p, v, state);
  const { compact, portrait, w, x } = v,
    k = compact ? (portrait ? 0.712 : 0.818) : 1;
  const left = w - (state.touch ? 82 : compact ? 26 : x);
  const y = compact ? 36 : 57;
  const me = state.drivers[0];
  p.digits(clock(state.session.elapsed + me.penalty), left, y, 34 * k, ivory, "right", 0.964);
  const r = readings(state);
  const y2 = y + 42 * k;
  p.mark("boost", left - 149 * k, y2, 22 * k, lime);
  p.digits(`${me.gates}/${gates.length}`, left - 128 * k, y2, 18 * k, lime);
  if (r.gate !== undefined) {
    p.mark(r.side, left - 75 * k, y2, 16 * k, ivory);
    p.digits(r.gate, left - 14 * k, y2, 17 * k, ivory, "right");
    p.text("M", left + 1 * k, y2, 13 * k, ivory, "right");
  }
}

export function nearby(p: Pen, { w, h, compact }: Viewport, state: HudState) {
  for (const side of [-1, 1]) {
    const rival = proximity(state.drivers, side);
    if (!rival) continue;
    const x = side > 0 ? 0 : w;
    const gap = Math.abs(state.drivers[0].distance - rival.distance);
    const alert = gap < 5 ? fire : lime;
    const k = compact ? 0.721 : 1;
    const y = h * (state.touch ? 0.46 : 0.491);
    p.fade(x - 123 * k, y - 93 * k, 246 * k, 195 * k, tint(ink, 0.788), clear, "radial");
    p.mark(side > 0 ? "left" : "right", x + 26 * k * side, y, 35 * k, alert);
    p.text(
      liveries[rival.index].name,
      x + 12 * k * side,
      y + 28 * k,
      14 * k,
      ivory,
      side > 0 ? "left" : "right",
      0.83,
      0.14,
    );
  }
}
