import type { Rect } from "@crystal/2d";
import type { Input } from "./game.ts";

export type Button = Rect & { key: Input["key"]; label: string };
export type Layout = ReturnType<typeof arrange>;

function touch(w: number, h: number, margin: number): Button[] {
  const width = Math.min(w - 26, 525);
  const height = Math.min(70, Math.max(46, margin * 0.54));
  const x = (w - width) / 2,
    y = h - height - (margin - height) * 0.56;
  const unit = width / 3;
  return [
    { key: "left", x, y, width: unit * 0.86, height, label: "左拨板" },
    { key: "launch", x: x + unit * 0.93, y, width: unit * 1.14, height, label: "蓄力发射" },
    { key: "right", x: x + unit * 2.14, y, width: unit * 0.86, height, label: "右拨板" },
    { key: "restart", x: w - 76, y: 5, width: 68, height: 44, label: "重开" },
  ];
}

function keyboard(x: number, top: number, s: number): Button[] {
  const actions: Pick<Button, "key" | "label">[] = [
    { key: "launch", label: "按住蓄力 · 松开发射" },
    { key: "left", label: "左拨板" },
    { key: "right", label: "右拨板" },
    { key: "restart", label: "重新开始" },
  ];
  return actions.map(({ label, key }, index) => ({
    key,
    label,
    x,
    y: top + index * 60 * s,
    width: 265 * s,
    height: 51 * s,
  }));
}

export function arrange(w: number, h: number) {
  const phone = w / h < 1.15;
  const reserved = Math.min(h * 0.24, Math.max(108, Math.min(h * 0.15, 149)));
  const extent = phone ? Math.max(19.6 / (1 - (2 * reserved) / h), (15.36 * h) / w) : 21.62;
  const margin = h * (0.5 - 9.8 / extent);
  const left = (w - h * 0.654) / 4;
  const scale = Math.min(1.44, h / 832, (2 * left - 16) / 325);
  const x = w - left - 132.5 * scale,
    y = (h - 488 * scale) / 2;
  const buttons = phone ? touch(w, h, margin) : keyboard(x, y + 251 * scale, scale);
  return { phone, extent, margin, left, scale, x, y, buttons, w, h };
}
