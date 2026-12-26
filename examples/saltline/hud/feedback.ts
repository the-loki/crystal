import { launchTime } from "../field.ts";
import type { HudAction, HudState, Target, Viewport } from "./layout.ts";
import { clear, fire, type Icon, ink, ivory, lime, navy, type Pen, tint } from "./pen.ts";

export function lights(p: Pen, v: Viewport, s: HudState) {
  const { session } = s;
  const go = session.phase === "race";
  if (go && session.clock > 0.713) return;
  const k = v.compact ? 0.72 : 1;
  const x = v.w / 2,
    y = v.portrait ? 149 : v.compact ? 53 : 102;
  p.slash(x - 107 * k, y - 31 * k, 214 * k, 62 * k, tint(ink, 0.849));
  for (let i = 0; i < 3; i++) {
    const f = i < Math.floor(session.clock + 0.000001) + 1;
    const lit = f || go;
    const color = go ? lime : fire;
    const pos = x + (i - 1) * 61 * k;
    p.disk(pos, y, 23 * k, tint(ivory, 0.196));
    p.disk(pos, y, 21 * k, navy);
    if (lit) {
      p.fade(pos - 41 * k, y - 41 * k, 82 * k, 82 * k, tint(color, 0.484), clear, "radial");
      p.disk(pos, y, 17 * k, color);
      p.disk(pos, y - 2 * k, 12 * k, tint(ivory, 0.344));
    }
  }
  const mid = y + 76 * k;
  if (go) p.text("GO", x, mid, 60 * k, lime, "center", 0.4, 0.187);
  else
    p.digits(
      Math.max(1, launchTime - Math.floor(session.clock + 0.000001)),
      x,
      mid,
      55 * k,
      ivory,
      "center",
    );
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
