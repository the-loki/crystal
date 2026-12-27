import type { Rect } from "@crystal/2d";
import type { Optional } from "@crystal/core";
import type { FlightAction } from "../controls.ts";
import type { Display } from "../scene.ts";
import type { Mission } from "../survey/index.ts";
import { selectors } from "../survey/scope.ts";
import { contracts } from "../survey/trials.ts";
import { mapBox } from "./chart.ts";
import { onboard, scanLine, sideControls } from "./cockpit.ts";
export type Screen = Display & { paused: boolean; touch: boolean; pad?: boolean };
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

function touring({ w, h, edge, portrait, compact }: View) {
  const right = w - edge,
    small = portrait || compact;
  const top = small ? 22 : 38;
  const y = h - (small ? 72 : 108);
  const span = small ? 45 : 56;
  const d = span + 7;
  const base = right - (d * 3 + 4);
  const sky = portrait ? y - 86 : top;
  const left = edge;
  const width = small ? 108 : 127;
  return [
    box("lastView", base, y, span, span),
    box("scan", base + d, y, span, span),
    box("nextView", base + 2 * d, y, span, span),
    box("tour", right - (small ? 88 : 106), top, small ? 88 : 106, 44),
    box("scope", right - (small ? 211 : 251), top, small ? 115 : 136, 44),
    box("sun", left, sky, width, 40),
    box("weather", left + width + 9, sky, width, 40),
  ];
}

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
    box("tour", w - (v ? 311 : c ? 324 : 378), v ? 15 : c ? 17 : 22, v || c ? 110 : 132, 42),
    box("scope", w - (v ? 194 : c ? 207 : 238), v ? 15 : c ? 17 : 22, v || c ? 110 : 132, 42),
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
  const start = s.journal.page * 4;
  const page = contracts.slice(start, start + 4);
  if (portrait) {
    const left = v.w * 0.5 - 194;
    const y0 = y + w + 49;
    return [
      box("jobs", left + 260, y0 - 43, 128, 38),
      ...page.map(({ id }, i) =>
        box(id, left + (i % 2) * 198, y0 + Math.floor(i / 2) * 64, 190, 56),
      ),
    ];
  }
  const step = small ? 49 : 83;
  const at = y + (small ? 33 : 55);
  return [
    box("jobs", left + room - 122, at - (small ? 43 : 52), 122, 38),
    ...page.map(({ id }, i) => box(id, left, at + i * step, room, step - 7)),
  ];
}

export function consoleArea(v: View) {
  const { w, h, portrait, compact } = v;
  const small = portrait || compact;
  const x = portrait ? 14 : compact ? 26 : v.edge;
  const y = portrait ? 17 : compact ? 14 : 32;
  const width = w - 2 * x;
  const step = small ? 43 : 52;
  const name = portrait ? 128 : compact ? 197 : 258;
  const bar = portrait ? 54 : compact ? 50 : 61;
  const bottom = h - (portrait ? 23 : compact ? 18 : 36) - bar;
  return { small, x, y, width, step, name, bar, bottom };
}
function consoleButtons(v: View): Button[] {
  const { small, x, y, width, step, name, bar, bottom } = consoleArea(v);
  const gap = v.portrait ? 4 : small ? 7 : 11;
  const tile = (width + gap) / 5;
  const exit = v.portrait ? step : small ? 96 : 113;
  return [
    box("previous", x, y, step, step),
    box("next", x + step + name, y, step, step),
    box("divide", x + step * 2 + name + gap, y, v.portrait ? 96 : small ? 115 : 148, step),
    box("scope", x + width - exit, y, exit, step),
    ...selectors.map((action, i) => box(action, x + i * tile, bottom, tile - gap - 0.01, bar)),
  ];
}
export function headerY(v: View) {
  return v.portrait || v.compact ? 39 : 48;
}
export function buttons(v: View, s: Mission, paused: boolean): Button[] {
  const { w, h, touch, portrait, compact } = v;
  const y = headerY(v) - 23;
  const pause = box("pause", w - (compact || portrait ? 61 : 87), y, 46, 46);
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
  if (s.scope) return consoleButtons(v);
  if (s.tour) return touring(v);
  if (s.phase === "dock" || s.phase === "report") return menu(v, s.phase === "report");
  if (s.phase === "link" || s.phase === "totality") return [box("skip", w - 142, h - 65, 112, 43)];
  const chart = box("map", w - (compact || portrait ? 117 : 141), y, 46, 46);
  const scope = box("scope", chart.x - 55, y, 46, 46);
  if (touch)
    return [pause, chart, scope, ...(onboard(s) ? sideControls(v, touchPanel(v)) : touchPanel(v))];
  return [
    pause,
    chart,
    scope,
    ...(s.locked
      ? [box("scan", w * 0.5 - 125, onboard(s) ? scanLine(v) - 26 : h - 127, 250, 52)]
      : []),
  ];
}
export function hit(targets: Button[], px: number, py: number, scale: number): Optional<Key> {
  const x = px / scale,
    y = py / scale;
  return targets.find((t) => x >= t.x && y >= t.y && x < t.x + t.width && y < t.y + t.height)
    ?.action;
}
