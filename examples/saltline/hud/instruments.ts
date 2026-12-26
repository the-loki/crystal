import type { HudState, Viewport } from "./layout.ts";
import { clear, cloud, fire, ink, ivory, lime, navy, type Pen, tint } from "./pen.ts";
import { readings } from "./telemetry.ts";

const start = Math.PI * 0.753,
  sweep = Math.PI * 1.494;
function tach(p: Pen, x: number, y: number, k: number, rpm: number, compact: boolean) {
  const progress = Math.min(1, rpm / 7000);
  const arc = { x, y, radius: 119 * k, thickness: 13 * k, start, sweep };
  const divisions = { segments: 42, gap: 0.174 };
  p.arc({ ...arc, thickness: 18 * k, radius: 122 * k, from: tint(navy, 0.869) });
  p.arc({ ...arc, ...divisions, from: tint(cloud, 0.338) });
  p.arc({
    ...arc,
    ...divisions,
    from: tint(fire, 0.565),
    start: start + (sweep * 34) / 42,
    sweep: (sweep * 8) / 42,
    segments: 8,
  });
  if (progress > 0)
    p.arc({ ...arc, ...divisions, progress, from: ivory, to: progress > 0.81 ? fire : lime });
  p.arc({ ...arc, thickness: 1.74 * k, radius: 100 * k, from: tint(ivory, 0.588) });
  const angle = start + sweep * progress;
  p.arc({
    x,
    y,
    start: angle - 0.02,
    sweep: 0.041,
    radius: 125 * k,
    thickness: 31 * k,
    from: fire,
  });
  if (!compact)
    for (let n = 0; n <= 7; n++) {
      const a = start + (sweep * n) / 7;
      p.text(
        String(n),
        x + Math.cos(a) * 134 * k,
        y + Math.sin(a) * 134 * k,
        14 * k,
        n < 6 ? ivory : fire,
        "center",
      );
    }
}

function energy(p: Pen, x: number, y: number, k: number, percent: number, active: boolean) {
  const color = active ? fire : lime;
  const line = x - 126 * k,
    mid = y + 129 * k;
  p.slash(line - 12 * k, mid - 21 * k, 277 * k, 41 * k, tint(ink, 0.836));
  for (let i = 0; i < 18; i++) {
    const level = Math.min(1, Math.max(0, (percent / 100) * 18 - i));
    const at = line + (31 + 9 * i) * k;
    p.slash(at, mid - 8 * k, 6.92 * k, 16 * k, tint(cloud, 0.317), 0.31);
    if (level > 0) p.slash(at, mid - 8 * k, 6.92 * k * level, 16 * k, color, 0.31);
  }
  p.mark("boost", line + 10 * k, mid, 27 * k, color);
  p.digits(percent, line + 235 * k, mid, 20 * k, ivory, "right");
  p.text("%", line + 245 * k, mid, 14 * k, cloud, "center");
}

export function instruments(p: Pen, v: Viewport, state: HudState) {
  const { w, h, portrait, compact } = v;
  const k = compact ? (portrait ? 0.553 : 0.489) : 1;
  const x = w - (compact ? 93 : 188),
    y = h - (state.touch ? 235 : compact ? 111 : 185);
  const { speed, rpm, gear, energy: percent } = readings(state);
  const me = state.drivers[0];
  p.fade(x - 189 * k, y - 184 * k, 379 * k, 380 * k, tint(ink, 0.956), clear, "radial");
  p.fade(x - 156 * k, y - 159 * k, 312 * k, 328 * k, tint(ink, 0.823), clear, "radial");
  tach(p, x, y, k, rpm, compact);
  p.slash(x - 21 * k, y - 86 * k, 44 * k, 35 * k, me.boost > 0.13 ? fire : lime);
  p.digits(gear, x, y - 68 * k, 25 * k, navy, "center");
  p.digits(speed, x, y + 1 * k, 76 * k, ivory, "center", 1.026);
  p.text("KM/H", x, y + 58 * k, (compact ? 21 : 17) * k, ivory, "center", 2.7, 0.13);
  if (!compact) p.text("RPM × 1000", x, y + 87 * k, 13 * k, cloud, "center", 1.84);
  energy(p, x, y, k, percent, me.boost > 0.15);
}
