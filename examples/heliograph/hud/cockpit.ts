import { exposureTicks } from "../survey/fieldwork.ts";
import type { Mission } from "../survey/state.ts";
import { selectedTrial } from "../survey/trials.ts";
import { accent, aqua, black, honey, muted, type Pen, tint, white } from "./ink.ts";
import type { Button, Screen, View } from "./layout.ts";
import { keycap } from "./menus.ts";

export function onboard(s: Pick<Mission, "camera" | "phase">) {
  return s.camera === 2 && (s.phase === "flight" || s.phase === "roam");
}

// The trial starts its countdown only inside the pad with gear on deck.
// Retain the distance for inspection while retiring the off-axis turn arrow.
export function holdingPad(s: Mission) {
  return (
    onboard(s) &&
    s.phase === "roam" &&
    s.journal.progress > 0 &&
    selectedTrial(s.journal)?.id === "eastport"
  );
}

// The pointer target and the keyboard prompt share a rectangle.
export function scanLine(v: View) {
  return Math.max(v.portrait ? 165 : 106, v.h * 0.239);
}

const stacked = (v: View) => v.w < v.h * 1.75;

// Retain the original actions. In landscape, the utility keys ride next to the
// left thumb and scanning moves next to thrust. On short portrait screens the
// two rows compress together beneath the primary instrument.
export function sideControls(v: View, keys: Button[]) {
  if (v.portrait) {
    const span = Math.min(136, v.h * 0.165);
    const scale = Math.min(1, (span - 8) / 117);
    for (const key of keys) {
      key.y = v.h - span + (key.y - v.h + 136) * scale;
      key.height *= scale;
    }
  } else if (stacked(v)) {
    // A third column would cover both turbine and navigation dials on a tablet.
    for (const key of keys) {
      if (key.action === "guide" || key.action === "recover" || key.action === "scan") {
        key.y = v.h - 197;
        key.x = key.action === "scan" ? v.w - 131 : key.action === "guide" ? 12 : 72;
        key.width = key.action === "scan" ? 119 : 54;
        key.height = 53;
      } else key.x += key.x < v.w * 0.5 ? -15 : 15;
    }
  } else {
    for (const key of keys) {
      if (key.action === "guide" || key.action === "recover") {
        key.x = 147;
        key.width = 54;
        key.y = v.h - (key.action === "guide" ? 136 : 75);
        key.height = key.action === "guide" ? 53 : 56;
      }
      if (key.action === "scan") {
        key.width = Math.min(82, Math.floor(v.w * 0.5 - v.h * 0.465 - 152));
        key.x = v.w - 152 - key.width;
        key.y = v.h - 136;
        key.height = 117;
      }
    }
  }
  return keys;
}

export function readoutSlot(v: View) {
  if (v.portrait) return { x: v.w - 84, y: 84, width: 72, height: 44 };
  if (v.touch && stacked(v)) return { x: v.w - 131, y: v.h - 245, width: 119, height: 38 };
  if (v.touch) return { x: v.w - 135, y: v.h - 184, width: 108, height: 38 };
  const side = v.compact ? 117 : 164;
  return {
    x: v.w - (v.compact ? 29 : v.edge) - side,
    y: v.h - (v.compact ? 29 : 49) - side,
    width: side,
    height: side,
  };
}

export function scanProgress({ session: s, links }: Pick<Screen, "session" | "links">) {
  if (s.phase !== "roam") return links[s.leg].signal;
  return selectedTrial(s.journal)?.id === "prism"
    ? s.journal.entry / exposureTicks
    : s.journal.progress;
}
export function readings(
  p: Pick<Pen, "rect" | "code">,
  v: View,
  state: Pick<Screen, "vehicle" | "position" | "session" | "links">,
) {
  const { vehicle: f, position, session: s } = state;
  const { x, y, width: w, height: h } = readoutSlot(v);
  const speed = Math.round(f.speed * 3.6);
  const altitude = Math.round(position[1]);
  const clearance = Math.round(f.clearance);
  const ink = f.clearance < 15 && !f.grounded && f.speed > 25 ? honey : aqua;
  if (v.portrait || v.touch) {
    const left = v.w - x - w;
    p.rect(left, y, w, h, tint(black, 0.62), 3);
    p.rect(x, y, w, h, tint(black, 0.62), 3);
    const r = y + h * 0.3,
      b = y + h * 0.74;
    p.code(`${altitude} M`, left + w * 0.5, r, 15, white, "center");
    p.code(`AGL ${clearance}`, left + w * 0.5, b, 12, ink, "center");
    // Holding the sensor key covers its own progress ring with the thumb.
    const scanning = s.scanning && s.locked;
    const level = scanning ? scanProgress(state) : f.throttle;
    p.code(
      scanning ? `SCAN ${Math.floor(level * 100)}%` : `${speed} KM/H`,
      x + w * 0.5,
      r,
      v.portrait ? 11.5 : 15,
      white,
      "center",
    );
    p.rect(x + 7, b - 2, w - 14, 4, tint(white, 0.23));
    p.rect(x + 7, b - 2, (w - 14) * level, 4, !scanning && f.boost > 0.14 ? accent : aqua);
    return;
  }
  // The physical speed and ground clearance display leaves the camera frustum
  // during a free look. In that case reserve both lines for the missing data.
  const away = Math.hypot(s.look.yaw, s.look.pitch) > 0.18;
  const climb = Math.round(f.climb);
  const pad = v.compact ? 9 : 13;
  const size = v.compact ? 14 : 19;
  p.rect(x, y, w, h * 0.38, tint(black, 0.66), 3);
  p.code(away ? "KM/H" : "ALT", x + pad, y + h * 0.112, 12, muted);
  p.code(away ? "AGL" : "V/S", x + pad, y + h * 0.268, 12, muted);
  p.code(away ? String(speed) : `${altitude} M`, x + w - pad, y + h * 0.112, size, white, "right");
  p.code(
    away ? `${clearance} M` : `${climb > 0 ? "+" : ""}${climb} M/S`,
    x + w - pad,
    y + h * 0.268,
    size,
    away ? ink : aqua,
    "right",
  );
}

export function instructions(
  p: Pen,
  v: View,
  s: Screen["session"],
  mode: string,
  key: string,
  action: string,
) {
  const { x, y, width: w, height: h } = readoutSlot(v);
  const a = x + (v.compact ? 20 : 28);
  p.rect(x, y + h * 0.4, w, h * 0.6, tint(black, 0.66), 3);
  p.disk(a, y + h * 0.488, 3, s.director ? aqua : honey);
  p.label(mode, a + 17, y + h * 0.488, 13, white, "left", 0.6);
  keycap(p, key, a, y + h * 0.674);
  p.label(action, a + 17, y + h * 0.674, 13, white);
  const free = s.phase === "roam";
  keycap(p, free ? "M" : "G", a, y + h * 0.876);
  p.label(free ? "航图" : s.assist ? "避障开" : "避障关", a + 17, y + h * 0.876, 13, white);
}
