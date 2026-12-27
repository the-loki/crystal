import type { Tour } from "../tour/control.ts";
import { ids, viewOf } from "../tour/views.ts";
import { accent, aqua, black, honey, muted, night, type Pen, tint, white } from "./ink.ts";
import type { Button, Screen, View } from "./layout.ts";
import { climate, keycap } from "./menus.ts";

function button(p: Pen, v: View, state: Screen, tour: Tour, b: Button) {
  const { action, x, y, width: w, height: h } = b;
  const cy = y + h * 0.5;
  const cx = x + w * 0.5;
  const light = action === "scan";
  p.rect(x, y, w, h, tint(light ? white : night, light ? 0.954 : 0.78), 3);
  p.stroke(x, y, w, h, tint(white, 0.31), 3);
  if (action === "sun" || action === "weather") {
    climate(p, v, state, b);
  } else if (action === "tour" || action === "scope") {
    const exit = action === "tour";
    p.mark(exit ? "close" : "scope", x + 18, cy, 18, exit ? white : aqua);
    p.label(exit ? "返回" : "机载分析", x + 34, cy, 14, white, "left", 0.82);
    if (!v.compact && !v.portrait && !v.touch) keycap(p, exit ? "J" : "K", x + w - 20, cy);
  } else if (light) {
    p.mark(tour.playing ? "pause" : "go", cx, cy, 23, night);
  } else p.mark("forward", cx, cy, 21, white, action === "lastView" ? Math.PI : 0);
}

const two = (value: number) => String(value).padStart(2, "0");

export function tourScreen(p: Pen, v: View, state: Screen, tour: Tour, buttons: Button[]) {
  const { edge: x, w, h, compact, portrait } = v;
  const small = compact || portrait;
  const item = viewOf(tour.id);
  const i = ids.indexOf(item.id);
  const y = buttons[0].y;
  const base = y + (small ? 22 : 26);
  const top = portrait ? 98 : small ? 118 : 175;
  p.gradient(0, 0, w, top, tint(black, 0.74), tint(black, 0), "vertical");
  const bottom = portrait ? 230 : small ? 152 : 230;
  p.gradient(0, h - bottom, w, bottom, tint(black, 0), tint(black, 0.92), "vertical");
  const line = base - (small ? 39 : 54);
  p.rect(x, line - 7, 18, 2.5, accent);
  p.code(`HR-07  /  ${two(i + 1)} — ${two(ids.length)}`, x + 27, line - 5, small ? 12 : 15, honey);
  p.label(
    item.title,
    x,
    base - (small ? 13 : 16),
    small ? 24 : 34,
    white,
    "left",
    small ? 1.75 : 3,
  );
  p.label(item.feature, x, base + (small ? 14 : 23), small ? 13 : 16, muted, "left", 0.63);
  if (!small && !v.touch) {
    const start = buttons[0].x,
      center = line - 5;
    keycap(p, ",", start - 23, center);
    keycap(p, ".", start + 6, center);
    p.label("切换镜头", start + 27, center, 14, muted);
    keycap(p, "SPACE", start + 124, center);
    p.label(tour.playing ? "定格" : "继续", start + 159, center, 14, muted);
  }
  const py = h - (small ? 12 : 27);
  const width = w - 2 * x;
  const gap = small ? 3 : 5;
  const stride = (width + gap) / ids.length;
  for (let j = 0; j < ids.length; j++) {
    const left = x + j * stride;
    p.rect(left, py, stride - gap, 2.6, tint(white, j < i ? 0.65 : 0.19));
    if (j === i) {
      const fill = ((stride - gap) * tour.frame) / item.frames;
      p.rect(left, py, Math.max(1, fill), 2.6, accent);
      p.rect(left + fill - 1.5, py - 2.25, 3, 7, white);
    }
  }
  for (const b of buttons) button(p, v, state, tour, b);
}
