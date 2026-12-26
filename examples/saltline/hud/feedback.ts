import { launchTime } from "../field.ts";
import type { HudAction, HudState, Target, Viewport } from "./layout.ts";
import { clear, fire, type Icon, ink, ivory, lime, navy, type Pen, tint } from "./pen.ts";

export function lights(p: Pen, v: Viewport, s: HudState) {
  const { session } = s;
  const go = session.phase === "race";
  if (go && session.clock > 0.713) return;
  const k = v.compact ? 0.699 : 1;
  const x = v.w * 0.5,
    y = v.portrait ? 140 : v.compact ? 46 : 85;
  const elapsed = Math.floor(session.clock + 0.000001);
  const signal = go ? lime : fire;
  p.slash(x - 148 * k, y - 34 * k, 296 * k, 68 * k, tint(ink, 0.928));
  const progress = go ? 1 : Math.min(1, session.clock / launchTime);
  p.slash(x - 154 * k, y + 33 * k, 296 * k, 3 * k, tint(ivory, 0.261));
  if (progress > 0) p.slash(x - 154 * k, y + 33 * k, 296 * k * progress, 3 * k, signal);
  p.slash(x + 47 * k, y - 24 * k, 1.6 * k, 48 * k, tint(ivory, 0.441));
  for (let i = 0; i < 3; i++) {
    const pos = x + (i * 59 - 107) * k;
    p.disk(pos, y, 23 * k, tint(ivory, 0.286));
    p.disk(pos, y, 21 * k, navy);
    if (go || i <= elapsed) {
      p.fade(pos - 33 * k, y - 33 * k, 66 * k, 66 * k, tint(signal, 0.497), clear, "radial");
      p.disk(pos, y, 17 * k, signal);
      p.disk(pos, y - 2 * k, 12 * k, tint(ivory, 0.345));
    }
  }
  if (go) p.text("GO", x + 94 * k, y, 36 * k, lime, "center", 0.4, 0.179);
  else p.digits(Math.max(1, launchTime - elapsed), x + 96 * k, y, 43 * k, ivory, "center");
}

export function callout(p: Pen, v: Viewport, s: HudState) {
  const { session, drivers } = s,
    me = drivers[0];
  if (session.crash > 0) {
    const band = tint(fire, session.crash * 0.469);
    p.fade(0, 0, v.w * 0.146, v.h, band);
    p.fade(v.w * 0.854, 0, v.w * 0.146, v.h, clear, band);
  }
  if (session.phase !== "race" || session.clock <= 0.713) return;
  const k = v.compact ? 0.714 : 1;
  const effect = session.flash > 0;
  const action =
    me.boost > 0.126 ? "BOOST" : me.draft > 0.175 ? "SLIPSTREAM" : me.drift > 0.17 ? "DRIFT" : "";
  const label = effect ? session.highlight : action;
  if (!label) return;
  const x = v.w / 2,
    y = v.portrait ? 146 : v.compact ? 43 : 88;
  const color = label === "MISSED" ? fire : lime;
  const opacity = effect ? Math.min(1, session.flash * 4) : 1;
  p.slash(x - 104 * k, y - 19 * k, 208 * k, 38 * k, tint(navy, 0.812 * opacity));
  p.slash(x - 107 * k, y - 19 * k, 6 * k, 38 * k, tint(color, opacity));
  p.text(label, x, y, 20 * k, tint(ivory, opacity), "center", 1.87, 0.166);
}

const icons: Partial<Record<HudAction, Icon>> = {
  left: "left",
  right: "right",
  gas: "gas",
  brake: "brake",
  handbrake: "handbrake",
  boost: "boost",
  pause: "pause",
};
export function touchControls(p: Pen, state: HudState, buttons: Target[]) {
  const c = state.session.control;
  const pressed: Partial<Record<HudAction, boolean>> = {
    left: c.left > 0.14,
    right: c.left < -0.14,
    gas: c.gas > 0.13,
    brake: c.brake > 0.13,
    handbrake: c.handbrake,
    boost: c.boost,
  };
  for (const b of buttons) {
    const icon = icons[b.action];
    if (!icon) continue;
    const center = b.x + b.width / 2,
      mid = b.y + b.height / 2;
    const lit = pressed[b.action];
    const color =
      b.action === "gas" || b.action === "boost"
        ? lime
        : b.action === "handbrake" || b.action === "brake"
          ? fire
          : ivory;
    p.list.push({
      x: b.x,
      y: b.y,
      width: b.width,
      height: b.height,
      stroke: tint(color, lit ? 1 : 0.62),
      strokeWidth: lit ? 2 : 1.4,
      color: lit ? color : tint(ink, 0.602),
      radius: Math.min(b.height * 0.319, 19),
    });
    p.mark(icon, center, mid, Math.min(b.width, b.height) * 0.56, lit ? navy : color);
  }
}
