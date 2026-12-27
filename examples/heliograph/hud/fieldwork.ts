import type { Vec3 } from "@crystal/geometry";
import { lock, sounder, spillway, transect, transit } from "../survey/fieldwork.ts";
import type { Instrument } from "../survey/instrument.ts";
import { onboard } from "./cockpit.ts";
import type { Fix } from "./guidance.ts";
import { accent, aqua, black, honey, night, type Pen, tint, white } from "./ink.ts";
import type { Screen, View } from "./layout.ts";
import { locator, rangeText } from "./navigation.ts";

function metric(data: Instrument) {
  if (data.id === "convoy") return `${Math.round((Math.abs(data.turn) * 180) / Math.PI)}°`;
  if (data.id === "prism") return `${data.samples + 1}/3  ${data.level} M`;
  if (data.id === "transect") return rangeText(Math.max(0, data.remaining));
  if (data.cue === "brake" || data.cue === "hover")
    return `${Math.round(data.stop - lock.start)} / ${lock.end - lock.start} M`;
  return rangeText(Math.abs(data.brakeIn));
}
const actions = {
  retry: ["F", "重新进近", "引导重试"],
  boost: ["SHIFT", "贴水加力", "按住加力"],
  thrust: ["W", "推进至制动点", "按住推进"],
  brake: ["S", "立即制动", "按住悬停制动"],
  hover: ["", "保持悬停", "保持悬停"],
  left: ["A", "向左对准", "按左对准"],
  right: ["D", "向右对准", "按右对准"],
  scan: ["", "锁定目标", "锁定目标"],
  descend: ["Q", "下降至目标", "按降调整高度"],
  climb: ["E", "上升至目标", "按升调整高度"],
  level: ["", "松开升降", "松开升降"],
};
export function cueLine(data: Instrument, touch: boolean) {
  const [key, title, gesture] = actions[data.cue];
  const action = touch ? gesture : key ? `${key}  ${title}` : title;
  return { action, value: metric(data) };
}
function gates(p: Pen, v: View, state: Screen, info: Extract<Instrument, { along: number }>) {
  const water = info.id === "transect";
  const route = water ? transect : spillway;
  const bounds = water ? sounder : lock;
  const chain = water ? [bounds.start, 465, 725, bounds.end] : [lock.gate, lock.start, lock.end];
  const project = (point: Vec3) =>
    locator(v, state.view.viewProjection, point, onboard(state.session));
  let nearest = true;
  for (const distance of chain) {
    const gap = distance - info.along;
    if (gap < 12 || gap > 1020) continue;
    const ink = water || distance === lock.gate ? aqua : honey;
    const alpha = nearest ? 0.98 : 0.58;
    for (const sign of [-1, 1]) {
      const side = bounds.half * sign;
      const at = (x: number, y: number) => project(transit(route, distance, x, y));
      for (const height of [bounds.low, bounds.high]) {
        const a = at(side, height);
        if (!a.visible) continue;
        const dx = at(side * 0.66, height);
        const dy = at(
          side,
          height + (height === bounds.low ? 1 : -1) * (bounds.high - bounds.low) * 0.35,
        );
        for (const b of [dx, dy]) {
          if (!b.visible || Math.hypot(a.x - b.x, a.y - b.y) < 1.1) continue;
          p.line(a.x, a.y, b.x, b.y, tint(night, alpha * 0.65), nearest ? 4.6 : 2.9);
          p.line(a.x, a.y, b.x, b.y, tint(ink, alpha), nearest ? 2.7 : 1.6);
        }
      }
    }
    nearest = false;
  }
}
function frame(p: Pen, v: View, fix: NonNullable<Fix>, ready: boolean) {
  const { x, y } = fix;
  const compact = v.portrait || v.compact;
  const r = compact ? 25 : 38;
  const ink = ready ? aqua : honey;
  for (const i of [-1, 1])
    for (const j of [-1, 1]) {
      const a = x + i * r,
        b = y + j * r * 0.65;
      p.line(a, b, a - i * 10, b, ink, 2);
      p.line(a, b, a, b - j * 8, ink, 2);
    }
  p.disk(x, y, 2, ink);
}
function ribbon(p: Pen, v: View, info: Instrument) {
  const { action, value } = cueLine(info, v.touch);
  const x = v.w / 2,
    y = v.portrait ? 151 : v.compact ? 87 : 119;
  const small = v.compact || v.portrait;
  const half = v.touch ? 121 : small ? 142 : 165;
  const urgent = info.cue === "brake" || info.cue === "retry";
  const color = urgent ? accent : info.cue === "scan" ? aqua : honey;
  p.rect(x - half, y - 18, half * 2, 36, tint(black, 0.78), 3);
  p.rect(x - half, y - 16, 4, 32, color, 1.5);
  p.label(action, x - half + 16, y, small ? 14 : 16, white, "left", 0.6);
  p.code(value, x + half - 14, y, small ? 14 : 16, color, "right");
  if (info.id !== "spillway" || info.cue === "retry") return;
  // The moving marker includes braking distance. The bright band is the landing zone.
  const width = half * 2;
  p.rect(x - half, y + 16, width, 3, tint(night, 0.86));
  p.rect(
    x - half + (width * lock.start) / lock.end,
    y + 16,
    (width * (lock.end - lock.start)) / lock.end,
    3,
    accent,
  );
  p.rect(
    x - half + width * Math.max(0, Math.min(1, info.stop / lock.end)) - 2,
    y + 12,
    4,
    10,
    white,
    1,
  );
}
export function fieldwork(p: Pen, v: View, screen: Screen, fix: Fix, info: Instrument) {
  const corridor = info.id === "transect" || info.id === "spillway";
  if (info.cue !== "retry") {
    if (corridor) gates(p, v, screen, info);
    else if (fix?.visible) frame(p, v, fix, screen.session.locked);
  }
  if (!v.touch || v.portrait || !screen.session.locked || onboard(screen.session))
    ribbon(p, v, info);
  return corridor || !!fix?.visible;
}
