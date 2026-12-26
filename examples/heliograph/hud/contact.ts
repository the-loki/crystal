import { itinerary } from "../survey/route.ts";
import { accent, aqua, black, honey, muted, type Pen, tint, white } from "./ink.ts";
import type { Button, Screen, View } from "./layout.ts";
import { two } from "./navigation.ts";

export function contact(p: Pen, v: View, { session: s }: Screen, buttons: Button[]) {
  const t = itinerary[s.leg];
  const solar = s.phase === "totality";
  const tiny = v.portrait || v.compact;
  const x = tiny ? 26 : v.edge,
    y = v.h - (tiny ? 44 : 67);
  const height = tiny ? 113 : 177;
  p.gradient(0, v.h - height, v.w, height, tint(black, 0), tint(black, 0.952), "vertical");
  p.line(x, y - 35, x + (tiny ? 16 : 27), y - 35, accent, 2.5);
  const a = x + (tiny ? 26 : 39);
  p.code(solar ? "S01   /   TOTALITY" : `${t.code}   /   ${t.trace}`, a, y - 35, 13, honey);
  const w = p.label(solar ? "日全食" : t.title, x, y, tiny ? 21 : 29, white, "left", 1.55);
  if (!solar) {
    const b = x + w + (tiny ? 18 : 30);
    p.mark("check", b, y, 18, aqua);
    p.label("已联通", b + 17, y, 15, aqua, "left", 1);
  } else p.code(`00:${two(Math.max(0, 840 - s.age) / 60)}`, x + w + 22, y, 20, muted);
  const skip = buttons[0];
  if (skip) {
    const cy = skip.y + skip.height / 2;
    p.label("跳过", skip.x + 42, cy, 14, white, "center", 1);
    p.mark("forward", skip.x + 77, cy, 17, white);
  }
}
