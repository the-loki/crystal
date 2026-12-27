import type { Channel, Telemetry } from "../telemetry.ts";
import {
  accent,
  aqua,
  black,
  type Color,
  honey,
  muted,
  night,
  type Pen,
  tint,
  white,
} from "./ink.ts";
import { type Button, consoleArea, type View } from "./layout.ts";
import { keycap } from "./menus.ts";

const channels: Record<Channel, readonly [string, string]> = {
  shaded: ["最终画面", "切换通道查看表面，点按下方选项调整画质。"],
  depth: ["反向深度", "按相机距离着色，蓝色近，橙色远。"],
  normal: ["世界法线", "红、绿、蓝分别表示法线的 X、Y、Z 分量。"],
  roughness: ["粗糙度", "黑色表面光滑，白色表面粗糙。"],
  fresnel: ["正入射反射率", "明亮区域在光线垂直入射时反射更多。"],
  indirect: ["间接光", "查看主通道保存的间接光，已抵消预曝光。"],
  motion: ["运动矢量", "色相表示上一帧的方向，越亮表示位移越大。"],
  meshlets: ["几何簇", "岩石表面按当前可见三角形簇分色。"],
  pages: ["几何分页", "岩石表面按 GPU 选中的几何页分色。"],
  residency: ["驻留状态", "岩石的叶页为绿，父页为蓝，缺页回退为橙。"],
};
const dials = {
  resolution: ["时域重建", "Y"],
  fog: ["大气雾", "U"],
  ao: ["环境遮蔽", "I"],
  bloom: ["辉光", "O"],
  exposure: ["曝光", "L"],
} as const;
const words: Record<string, string> = {
  native: "原生",
  quality: "质量",
  balanced: "均衡",
  performance: "性能",
  volume: "体积",
  height: "高度",
  distance: "距离",
  off: "关",
  half: "半分辨率",
  full: "全分辨率",
  scene: "开",
  manual: "手动",
  auto: "自动",
};
function selector(p: Pen, v: View, b: Button, t: Telemetry) {
  const { action, x, y, width: w, height: h } = b;
  if (!(action in dials)) return;
  const [label, key] = dials[action as keyof typeof dials];
  const selected = t.selection[action];
  const mobile = v.portrait || v.compact;
  const left = v.portrait ? x + w * 0.5 : x + (mobile ? 13 : 18);
  const align = v.portrait ? "center" : "left";
  const live = selected !== "off";
  p.rect(x, y, w, h, tint(live ? night : black, 0.88), 4);
  p.stroke(x, y, w, h, tint(white, live ? 0.29 : 0.13), 4);
  p.rect(x + 6, y, w - 12, 1.6, live ? aqua : tint(white, 0.22));
  p.label(label, left, y + h * 0.31, mobile ? 12 : 14, muted, align, 0.5);
  p.label(
    words[selected] ?? selected,
    left,
    y + h * 0.69,
    mobile ? 14.5 : 18,
    live ? white : muted,
    align,
    0.5,
  );
  if (!v.touch && !v.portrait) keycap(p, key, x + w - 22, y + h * 0.5);
}
function compare(p: Pen, t: Telemetry, b: Button, small: boolean) {
  const { x, y, width: w, height: h } = b;
  const mid = y + h * 0.5;
  const split = t.split;
  p.rect(x, y, w, h, tint(night, 0.84), 3);
  p.stroke(x, y, w, h, tint(muted, 0.38), 3);
  const px = x + (small ? 12 : 16);
  p.stroke(px, mid - 7, 15, 14, muted, 1.5, 1.2);
  p.rect(px + 1 + (split ?? 0.5) * 13, mid - 5.5, (1 - (split ?? 0.5)) * 13, 11, aqua);
  if (split === undefined) p.label("深度对照", px + 22, mid, small ? 13 : 16, white);
  else if (split === 0) p.label("全幅", px + 23, mid, small ? 14 : 16, white);
  else
    p.code(
      `${Math.round(split * 100)} / ${100 - Math.round(split * 100)}`,
      px + 21,
      mid,
      small ? 12.5 : 16,
      white,
    );
}
function header(p: Pen, v: View, t: Telemetry, controls: Button[]) {
  const { small, x, y, width, step, name } = consoleArea(v);
  const [left, right, split, exit] = controls;
  const center = x + step + name * 0.5,
    mid = y + step * 0.5;
  p.rect(x, y, name + step * 2, step, tint(black, 0.88), 4);
  p.stroke(x, y, name + step * 2, step, tint(white, 0.31), 4);
  const [title, description] = channels[t.channel];
  p.label(title, center, mid, small ? 18 : 22, white, "center", 1.4);
  for (const b of [left, right]) {
    const dir = b === left ? Math.PI : 0;
    p.mark("forward", b.x + step * 0.5, mid, 18, aqua, dir);
  }
  compare(p, t, split, small);
  p.rect(exit.x, exit.y, exit.width, exit.height, tint(night, 0.88), 4);
  p.stroke(exit.x, exit.y, exit.width, exit.height, tint(muted, 0.55), 4);
  if (v.portrait) p.mark("close", exit.x + step * 0.5, mid, 20);
  else {
    p.label("关闭", exit.x + 16, mid, small ? 14 : 17, white, "left", 1);
    if (v.touch) p.mark("close", exit.x + exit.width - 24, mid, 16);
    else keycap(p, "K", exit.x + exit.width - 23, mid);
  }
  const stride = (name + step * 2 + 3) / t.count;
  for (let i = 0; i < t.count; i++)
    p.rect(
      x + i * stride,
      y + step + 6,
      stride - 3,
      2.5,
      i === t.index ? accent : tint(white, 0.36),
    );
  p.label(
    description,
    x,
    y + step + (small ? 29 : 37),
    small ? 13.5 : 16,
    white,
    "left",
    0.45,
    500,
    width,
  );
  if (!v.portrait) {
    const { size } = t;
    const right = exit.x - (small ? 22 : 32);
    p.code("CRYSTAL  /  WEBGPU", right, mid - 11, small ? 11 : 13, aqua, "right", 0.11);
    p.code(`${size.width} × ${size.height}`, right, mid + 10, small ? 15 : 18, white, "right");
  }
}
function legend(p: Pen, v: View, t: Telemetry) {
  const { small, x, y, step, width } = consoleArea(v);
  const w = v.portrait ? 185 : small ? 220 : 274;
  const a = x + width - w;
  const b = y + step + (v.portrait ? 50 : small ? 25 : 34);
  const size = small ? 11 : 13;
  if (t.channel === "depth" || t.channel === "roughness" || t.channel === "fresnel") {
    const depth = t.channel === "depth";
    const range = t.range ?? 0;
    const distance = (n: number) =>
      n >= 1000 ? `${(n / 1000).toFixed(n % 1000 ? 1 : 0)} KM` : `${Math.round(n)} M`;
    const values = depth
      ? ["0 M", distance(Math.sqrt(range + 1) - 1), distance(range)]
      : ["0.0", "0.5", "1.0"];
    p.rect(a - 9, b - 8, w + 18, 39, tint(night, 0.84), 3);
    const cold: Color = depth ? [0.045, 0.12, 0.26, 1] : [0, 0, 0, 1];
    const center: Color = depth ? [0.08, 0.84, 0.9, 1] : [0.5, 0.5, 0.5, 1];
    const far: Color = depth ? [1, 0.67, 0.28, 1] : [1, 1, 1, 1];
    p.gradient(a, b, w * 0.5, 6, cold, center, "horizontal", 2);
    p.gradient(a + w * 0.5, b, w * 0.5, 6, center, far, "horizontal", 2);
    for (const [i, text] of values.entries())
      p.code(
        text,
        a + i * w * 0.5,
        b + 19,
        size,
        white,
        i === 0 ? "left" : i === 1 ? "center" : "right",
      );
  } else if (!v.portrait && ["meshlets", "residency", "pages"].includes(t.channel)) {
    p.rect(a - 9, b - 9, w + 18, 32, tint(night, 0.86), 3);
    p.label("可见岩石三角形", a, b + 7, size + 1, muted);
    p.code(t.geometry.triangles.toLocaleString("en-US"), a + w, b + 7, size + 1, aqua, "right");
  }
}

function markers(p: Pen, v: View, t: Telemetry) {
  const { x, y, step, small, bottom } = consoleArea(v);
  if (t.split && t.split < 1) {
    const at = v.w * t.split;
    const from = y + step + (small ? 55 : 76);
    const to = bottom - (v.portrait ? 138 : small ? 73 : 111);
    p.line(at, from, at, to, tint(black, 0.54), 3.3);
    p.line(at, from, at, to, tint(white, 0.85), 1);
    for (const k of [from, to]) p.line(at - 6, k, at + 6, k, white, 2.4);
  }
  if (v.portrait) p.code(`${t.size.width} × ${t.size.height}`, x, y + step + 52, 14, aqua);
  else if (!small) {
    p.code("[  ]", x, y + step + 68, 14, honey);
    p.label("切换通道", x + 51, y + step + 68, 14, muted);
    p.code("\\", x + 137, y + step + 68, 15, honey);
    p.label("分屏", x + 160, y + step + 68, 14, muted);
  }
}

function readouts(p: Pen, v: View, t: Telemetry) {
  const { x, small, width, bottom } = consoleArea(v);
  const row = v.portrait ? 52 : 0;
  const columns = v.portrait ? 3 : 6;
  const field = width / columns;
  const mb = (b: number) => `${(b / 1048576).toFixed(small ? 0 : 1)} MiB`;
  const pair = ({ resident, capacity }: { resident: number; capacity: number }) =>
    `${resident} / ${capacity}`;
  const { resident, pages } = t.geometry;
  const metrics = [
    ["提交实例", String(t.instances)],
    ["内存", mb(t.ram)],
    ["显存", mb(t.vram)],
    ["几何页", pages ? `${resident} / ${pages}` : "FIXED"],
    ["阴影页", pair(t.shadow)],
    ["纹理页", pair(t.texture)],
  ];
  for (const [i, [label, value]] of metrics.entries()) {
    const left = x + (i % columns) * field + (i % columns === 0 ? 0 : 13);
    const y = bottom - (small ? 26 : 40) - (i < 3 ? row : 0);
    const ink: Color = i < 3 ? white : aqua;
    if (i % columns > 0) p.rect(left - 13, y - 22, 1, small ? 30 : 36, tint(muted, 0.44));
    p.label(label, left, y - (small ? 17 : 24), small ? 12 : 14, muted, "left", 1);
    p.code(value, left, y + 3, small ? 15 : 19, ink);
  }
}

export function scopeScreen(p: Pen, v: View, t: Telemetry, buttons: Button[]) {
  const { y, step, bottom, small } = consoleArea(v);
  const top = y + step + (small ? 93 : 132);
  const edge = bottom - (v.portrait ? 164 : small ? 94 : 152);
  const shade = top * (small ? 0.64 : 0.7);
  p.gradient(0, 0, v.w, shade, tint(black, 0.94), tint(black, 0.63), "vertical");
  p.gradient(0, shade, v.w, top - shade, tint(black, 0.63), tint(black, 0), "vertical");
  p.gradient(0, edge, v.w, v.h - edge, tint(black, 0), tint(black, 0.98), "vertical");
  const length = v.portrait ? 104 : small ? 56 : 78;
  p.gradient(0, bottom - length - 35, v.w, 35, tint(black, 0), tint(black, 0.66), "vertical");
  p.rect(0, bottom - length, v.w, length, tint(black, 0.66));
  p.gradient(0, bottom, v.w, v.h - bottom, tint(black, 0.66), tint(black, 0), "vertical");
  markers(p, v, t);
  header(p, v, t, buttons);
  legend(p, v, t);
  readouts(p, v, t);
  for (const b of buttons) selector(p, v, b, t);
}
