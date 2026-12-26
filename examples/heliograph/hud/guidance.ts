import type { Vec3 } from "@crystal/geometry";
import { aim, bearing, distance, itinerary, routeLength } from "../survey/route.ts";
import { contracts, type Journal, selectedTrial } from "../survey/trials.ts";
import { accent, aqua, black, full, honey, muted, night, type Pen, tint, white } from "./ink.ts";
import type { Screen, View } from "./layout.ts";
import { azimuth, locator, rangeText, two } from "./navigation.ts";
import type { Relief } from "./relief.ts";

export function goal(j: Journal): Vec3 {
  const c = contracts[j.selected];
  if (j.stage !== "hold") return c.approach;
  if (c.id === "eastport") return [8224, 104, -2016];
  return c.position;
}
export function target(v: View, screen: Screen, relief: Relief) {
  const { session: s, view, position: pos } = screen;
  const t = itinerary[s.leg];
  const custom = s.phase === "roam" && s.marker;
  const task = selectedTrial(s.journal);
  if (s.phase === "roam" && !custom && !task) return;
  const point: Vec3 = task
    ? goal(s.journal)
    : custom
      ? [custom.x, Math.max(0, relief.at(custom.x, custom.z)) + 32, custom.z]
      : aim(s.leg, s.node);
  const rest = distance(pos, point);
  const total = rest + (custom || task ? 0 : routeLength(s.leg, s.node + 1));
  return {
    ...locator(v, view.viewProjection, point),
    code: task?.code ?? (custom ? "PIN" : t.code),
    range: rest,
    total,
    course: bearing(pos, point),
    destination: !!task || !!custom || s.node === t.path.length,
  };
}
export type Fix = ReturnType<typeof target>;

export function location(p: Pen, v: View, { session: s }: Screen, fix: Fix) {
  const t = itinerary[s.leg];
  const x = v.portrait ? 22 : v.compact ? 28 : v.edge;
  const y = v.portrait || v.compact ? 27 : 39;
  const free = s.phase === "roam";
  const small = v.portrait || v.compact;
  const j = s.journal;
  const trial = selectedTrial(j);
  const ink = free ? aqua : accent;
  p.code(
    free ? (trial?.code ?? "HR-07") : (fix?.code ?? t.code),
    x,
    y,
    small ? 13 : 16,
    ink,
    "left",
    0.12,
  );
  if (!free) {
    const a = x + (small ? 53 : 67);
    for (let i = 0; i < itinerary.length; i++) {
      const color = i === s.leg ? accent : i < s.leg ? aqua : tint(white, 0.35);
      p.rect(a + i * 15, y - 1.5, 11, i === s.leg ? 4 : 2.5, color, 1);
    }
    p.code(`${two(s.leg + 1)}/06`, a + 103, y, 12, muted);
  }
  if (free) {
    p.code(`${j.seals.filter(Boolean).length} / 4`, x + 74, y, 13, white);
    if (trial) {
      const done = j.seals[j.selected];
      if (done) p.mark("check", x + 141, y, 17, aqua);
      else {
        p.rect(x + 138, y - 2, 70, 4, tint(white, 0.28), 1.5);
        p.rect(x + 138, y - 2, 70 * j.progress, 4, aqua, 1.5);
      }
    }
  }
  const title = free ? (trial?.title ?? (s.marker ? "自定义航标" : "自由飞行")) : t.title;
  const yy = y + (small ? 27 : 37);
  const len = p.label(title, x, yy, small ? 18 : 26, white, "left", small ? 1 : 2);
  if (fix)
    p.code(
      rangeText(fix.total),
      x + len + (small ? 11 : 18),
      yy + 1,
      small ? 14 : 18,
      free ? aqua : honey,
    );
  if (free && (!v.portrait || !trial)) {
    const text = trial
      ? j.seals[j.selected]
        ? "委托完成"
        : trial.prompt
      : "打开航图，选择委托或标记位置";
    if (!v.portrait)
      p.label(text, x, yy + (small ? 27 : 36), small ? 13 : 14.5, white, "left", 1, 500);
  }
  if (!small && !free) p.label(t.action, x, yy + 36, 14.5, white, "left", 1.06, 500);
}
export function guidance(p: Pen, v: View, screen: Screen, fix: Fix) {
  const { session: s } = screen;
  if (!fix || s.locked || screen.vehicle.crashed || s.journal.seals[s.journal.selected]) return;
  const { x, y, visible, rotation, destination, range, code } = fix;
  const tiny = v.compact || v.portrait;
  const color = code === "PIN" ? aqua : honey;
  const r = tiny ? 12 : destination ? 20 : 15;
  if (!visible) {
    p.disk(x, y, r, tint(black, 0.76));
    p.mark("boost", x, y, 1.38 * r, color, rotation);
    return;
  }
  if (range < 27) return;
  if (destination) {
    p.arc(x, y, r + 6, 1.3, color, -0.13, full, 4, 0.15);
    p.disk(x, y, r - 1, tint(night, 0.68));
    p.mark("lock", x, y, r * 0.99, color);
  } else {
    p.disk(x, y, r, tint(night, 0.71));
    p.mark("pin", x, y, r * 1.76, color);
  }
  if (!tiny || destination) {
    const label = rangeText(range);
    const width = label.length * 8.7 + 21;
    const line = y - r - 21;
    p.rect(x - width * 0.5, line - 10, width, 20, tint(night, 0.79), 2);
    p.code(label, x, line, 13, white, "center");
  }
}
export function compass(p: Pen, v: View, screen: Screen, fix: Fix) {
  const { heading } = screen.vehicle;
  const x = v.w * 0.5,
    y = v.portrait ? 100 : v.compact ? 34 : 48;
  const deg = (heading * 180) / Math.PI;
  const span = v.portrait ? 126 : v.compact ? 144 : 213;
  const step = v.compact || v.portrait ? 3.9 : 5.4;
  const anchor = Math.round(deg / 5);
  for (let i = anchor - 9; i <= anchor + 9; i++) {
    const d = i * 5 - deg;
    const a = x + d * step;
    const k = Math.min(1, 4 * (1 - Math.abs(a - x) / span));
    if (k <= 0 || Math.abs(a - x) < 37) continue;
    const major = i % 3 === 0;
    const ink = tint(white, k * (major ? 0.85 : 0.53));
    p.line(a, y - 7, a, y - (major ? -3 : 1), ink, 1.2);
    if (major) {
      const value = ((i + 144) % 72) * 5;
      const label =
        value % 45 === 0 ? ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][value / 45] : String(value);
      p.code(label, a, y + 15, 11.5, ink, "center");
    }
  }
  p.rect(x - 29, y - 15, 58, 30, tint(night, 0.87), 3);
  p.code(`${azimuth(heading)}°`, x, y, 17, white, "center", 0.048);
  if (fix) {
    const a = fix.course - heading;
    const t = Math.max(
      -span,
      Math.min(span, (step * Math.atan2(Math.sin(a), Math.cos(a)) * 180) / Math.PI),
    );
    p.mark("go", x + t, y - 20, 11, fix.code === "PIN" ? aqua : accent, Math.PI / 2);
  }
}
