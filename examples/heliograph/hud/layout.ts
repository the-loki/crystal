import type { Rect } from "@crystal/2d";
import type { Optional } from "@crystal/core";
import type { FlightAction } from "../controls.ts";
import type { Display } from "../scene.ts";
import type { Mission } from "../survey/index.ts";

import { contracts } from "../survey/trials.ts";
import { mapBox } from "./chart.ts";
export type Screen = Display & { paused: boolean; touch: boolean };
export type Key = FlightAction;
export interface Button extends Rect {
  action: Key;
}
export type View = ReturnType<typeof viewport>;
export function viewport(width: number, height: number, touch: boolean) {
  if (!(width > 0 && height > 0 && Number.isFinite(width + height)))
    throw RangeError("Expected finite viewport dimensions");
  const portrait = width / height < 1.17;
  const compact = touch || width < 1060 || height < 564;
  const scale = portrait
    ? Math.min(width / 436, height / 680)
    : compact
      ? Math.min(width / 884, height / 444)
      : Math.min(width / 1440, height / 808);
  const w = width / scale,
    h = height / scale;
  const edge = portrait
    ? Math.max(24, (w - 640) / 2)
    : compact
      ? Math.max(32, (w - 1280) / 2)
      : Math.max(58, (w - 1960) / 2);
  const start = portrait
    ? Math.max(26, (w - 442) / 2)
    : compact
      ? Math.max(42, (w - 1000) / 2)
      : Math.max(91, (w - 1680) / 2);
  return { w, h, scale, portrait, compact, touch, edge, start };
}
const box = (action: Key, x: number, y: number, width: number, height: number): Button => ({
  x,
  y,
  width,
  height,
  action,
});

function menu({ w, h, compact: c, portrait: v, start: x }: View, report: boolean) {
  const small = c || v;
  const y = v ? h - 133 : c ? h * 0.715 : h * 0.687;
  const width = v ? w - x * 2 : c ? 326 : 417;
  const left = width * 0.574;
  const height = small ? 49 : 61;
  const side = small ? 86 : 105;
  const cell = (width - side - 12) / 2;
  return [
    box(report ? "restart" : "launch", x, y, left, height),
    box("roam", x + left + 10, y, width - left - 10, height),
    box("map", x, y + height + 10, side, 38),
    box("sun", x + side + 6, y + height + 10, cell, 38),
    box("weather", x + side + 12 + cell, y + height + 10, cell, 38),
  ];
}
function options({ w, h, start: x, compact, portrait }: View) {
  const width = portrait ? w - 2 * x : compact ? 340 : 414;
  const y = portrait ? h - 224 : compact ? h - 191 : h * 0.651;
  const d = width / 5;
  const actions: Key[] = ["recover", "camera", "assist", "hud", "restart"];
  return [
    box("pause", x, y, width, 54),
    box("sun", x, y + 119, width * 0.5 - 5, 44),
    box("weather", x + width * 0.5, y + 119, width * 0.5 - 5, 44),
    ...actions.map((key, i) => box(key, x + i * d, y + 64, d - 5, 47)),
  ];
}
function touchPanel({ w, h, portrait }: View) {
  const margin = portrait ? 13 : 27;
  const nav = portrait ? 49 : 54;
  const span = nav + 6;
  const a = w - margin - nav;
  return [
    box("left", margin, h - 75, nav, 56),
    box("right", margin + span, h - 75, nav, 56),
    box("up", margin, h - 136, nav, 53),
    box("down", margin + span, h - 136, nav, 53),
    box("thrust", a - 4, h - 120, nav + 4, 101),
    box("brake", a - span - 5, h - 75, nav, 56),
    box("boost", a - span - 5, h - 136, nav, 53),
    box("scan", w * 0.5 - 49, h - 75, 98, 56),
    box("guide", w * 0.5 - 49, h - 133, 46, 48),
    box("recover", w * 0.5 + 3, h - 133, 46, 48),
  ];
}
function assignments(v: View, s: Mission): Button[] {
  const { x, y, width: w } = mapBox(v);
  const { portrait, compact } = v;
  const small = compact || w < 564;
  const left = x + w + (small ? 36 : 65);
  const room = small ? 296 : 359;
  if (s.phase === "dock" || s.phase === "report") {
    if (portrait) return [box("roam", v.w * 0.5 - 162, y + w + 128, 324, 47)];
    return [box("roam", left, y + w - (small ? 39 : 69), room, 49)];
  }
  if (s.phase !== "roam") return [];
  if (portrait) {
    const left = v.w * 0.5 - 194;
    const y0 = y + w + 41;
    return contracts.map(({ id }, i) =>
      box(id, left + (i % 2) * 198, y0 + Math.floor(i / 2) * 64, 190, 56),
    );
  }
  const step = small ? 49 : 83;
  const at = y + (small ? 33 : 55);
  return contracts.map(({ id }, i) => box(id, left, at + i * step, room, step - 7));
}

export function buttons(v: View, s: Mission, paused: boolean): Button[] {
  const { w, h, touch, portrait, compact } = v;
  const pause = box("pause", w - (compact || portrait ? 61 : 87), 16, 46, 46);
  if (paused) return options(v);
  if (s.map) {
    const end = w - 20;
    return [
      box("map", end - 48, 12, 48, 46),
      box("zoomIn", end - 111, 12, 45, 46),
      box("zoomOut", end - 162, 12, 45, 46),
      box("home", end - 213, 12, 45, 46),
      ...assignments(v, s),
    ];
  }
  if (!s.hud) return touch ? [pause] : [];
  if (s.phase === "dock" || s.phase === "report") return menu(v, s.phase === "report");
  if (s.phase === "link" || s.phase === "totality") return [box("skip", w - 142, h - 65, 112, 43)];
  const chart = box("map", w - (compact || portrait ? 117 : 141), 16, 46, 46);
  if (touch) return [pause, chart, ...touchPanel(v)];
  return [pause, chart, ...(s.locked ? [box("scan", w * 0.5 - 125, h - 127, 250, 52)] : [])];
}
export function hit(targets: Button[], px: number, py: number, scale: number): Optional<Key> {
  const x = px / scale,
    y = py / scale;
  return targets.find((t) => x >= t.x && y >= t.y && x < t.x + t.width && y < t.y + t.height)
    ?.action;
}
