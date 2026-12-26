import { type Button, type HudState, radius, type View } from "./layout.ts";
import { bone, bronze, deep, gold, type Icon, ink, jade, type Paint, tint } from "./paint.ts";

function stick(p: Paint, v: View, s: HudState) {
  const active = s.stick;
  const x = active ? active.x / v.scale : 93,
    y = active ? active.y / v.scale : v.h - 97;
  const dx = (active?.dx ?? 0) / v.scale,
    dy = (active?.dy ?? 0) / v.scale;
  const scale = Math.max(1, Math.hypot(dx, dy) / radius);
  p.arc(x, y, radius, radius, tint(ink, 0.41));
  p.arc(x, y, radius, 1.42, tint(gold, 0.6));
  p.arc(x, y, radius - 5, 0.85, tint(gold, 0.44));
  for (let i = 0; i < 4; i++) {
    const q = (Math.PI / 2) * i;
    p.icon("jewel", x + radius * Math.sin(q), y - radius * Math.cos(q), 13, gold, q);
  }
  const u = x + dx / scale,
    t = y + dy / scale;
  p.arc(u, t, 23, 23, tint(deep, 0.94));
  p.arc(u, t, 22, 1.7, active ? jade : gold);
  p.icon("blade", u, t, 27, bone, active ? Math.atan2(dx, -dy) : 0);
}

function pad(p: Paint, b: Button, s: HudState) {
  const { action } = b;
  if (
    action === "move" ||
    action === "start" ||
    action === "retry" ||
    action === "hud" ||
    action === "restart"
  )
    return;
  const r = b.width / 2 - 2,
    x = b.x + b.width * 0.5,
    y = b.y + b.height * 0.5;
  const active =
    (action === "lock" && s.targets.some((t) => t.lock)) ||
    (action === "burst" && s.energy >= 0.999);
  const dim = (action === "burst" && !active) || (action === "heal" && !s.flasks);
  p.arc(x, y, r, r, active ? tint(deep, 0.92) : tint(ink, 0.649));
  p.arc(x, y, r, 1.5, dim ? bronze : active ? jade : tint(gold, 0.868));
  if (action === "attack" || active) p.arc(x, y, r - 5, 1, tint(gold, 0.712));
  if (action === "burst") p.arc(x, y, r, 3.2, gold, s.energy);
  p.icon(action, x, y, r * 1.12, dim ? tint(bone, 0.45) : active ? jade : bone);
  if (action === "heal")
    p.text(String(s.flasks), x + r * 0.83, y + r * 0.61, 16, bone, "center", 0, 26, true);
}

function token(p: Paint, x: number, y: number, r: number, id: Icon, label: string, active = false) {
  p.diamond(x, y, r + 2, tint(ink, 0.915));
  p.diamond(x, y, r, active ? jade : gold);
  p.diamond(x, y, r - 1.55, active ? deep : tint(ink, 0.95));
  p.icon(id, x, y, r * 0.934, active ? jade : bone);
  p.text(label, x, y + r + 10, 14, bone, "center", 0.33, r * 1.9, true);
}

function keys(p: Paint, v: View, s: HudState) {
  const k = v.compact ? 0.798 : 1,
    y = v.h - 82 * k;
  p.glow(122 * k, y, 204 * k, 104 * k, tint(ink, 0.64));
  token(p, 74 * k, y, 32 * k, "heal", "F");
  p.text(String(s.flasks), 111 * k, y + 8 * k, 21 * k, bone, "left", 0, 29, true);
  token(p, 177 * k, y, 32 * k, "burst", "E", s.energy >= 0.999);
  const x = v.w - 76 * k;
  p.glow(x - 67 * k, y, 196 * k, 114 * k, tint(ink, 0.63));
  token(p, x, y, 32 * k, "attack", "J");
  token(p, x - 72 * k, y, 32 * k, "parry", "K");
  token(p, x - 144 * k, y, 32 * k, "dodge", "Shift");
}

export function actions(p: Paint, v: View, s: HudState, buttons: readonly Button[]) {
  if (!s.touch) {
    if (s.hud) keys(p, v, s);
    return;
  }
  if (s.hud) stick(p, v, s);
  for (const b of buttons) pad(p, b, s);
}
