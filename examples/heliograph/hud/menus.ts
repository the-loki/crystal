import { gates } from "../survey/route.ts";
import { score } from "../survey/state.ts";
import { accent, aqua, black, full, honey, muted, night, type Pen, tint, white } from "./ink.ts";
import type { Button, Key, Screen, View } from "./layout.ts";

export function eclipse(p: Pen, x: number, y: number, r: number, time: number) {
  p.arc(x, y, r, 0.72, tint(honey, 0.7), -0.06, full, 44, 0.47);
  p.arc(x, y, r * 0.814, 1.38, accent, 0.16, full * 0.92);
  p.arc(x, y, r * 0.982, 2.2, white, time * 0.24 - 0.7, full * 0.09);
  p.disk(x, y, r * 0.657, accent);
  p.disk(x + r * 0.133, y - r * 0.073, r * 0.566, night);
  p.line(x - r * 1.26, y + r * 0.16, x + r * 1.26, y - r * 0.16, honey, 1.2);
  p.disk(x + r * 0.55, y - r * 0.07, r * 0.083, white);
}
export function keycap(p: Pen, s: string, x: number, y: number, bright = false) {
  const c = bright ? night : white;
  const length = Math.max(24, s.length * 8.4 + 10);
  p.stroke(x - length * 0.5, y - 11.5, length, 23, tint(c, 0.5), 3);
  p.code(s, x, y, 12.8, c, "center");
}
function launch(p: Pen, t: Button, touch: boolean) {
  const { x, y, width: w, height: h } = t;
  const mid = y + h * 0.5;
  p.rect(x, y, w, h, accent, 3);
  p.mark(t.action === "restart" ? "forward" : "go", x + 23, mid, 18, night);
  p.label(
    t.action === "restart" ? "返回基地" : "开始勘测",
    x + 44,
    mid - 0.5,
    w < 205 ? 16 : 18,
    night,
    "left",
    1.7,
    800,
  );
  if (!touch) keycap(p, t.action === "restart" ? "X" : "ENTER", x + w - 37, mid, true);
}
const times = {
  golden: "午后",
  dusk: "日落",
  night: "午夜",
  dawn: "晨曦",
  noon: "正午",
  cycle: "流转",
};
const skies = { local: "分区", clear: "晴朗", rain: "降雨", mist: "浓雾", dust: "沙尘" };
export function climate(p: Pen, v: View, state: Screen, t: Button) {
  const { x, y, width: w, height: h } = t;
  const daylight = t.action === "sun";
  const name = daylight
    ? state.session.tour?.lighting
      ? "预设"
      : times[state.dial.sun]
    : skies[state.dial.weather];
  const amount = daylight ? state.dial.daylight : state.dial.blend;
  const r = y + h * 0.5;
  const start = v.touch ? 13 : 38;
  if (state.paused) p.rect(x, y, w, h, tint(white, 0.1), 3);
  else p.line(x - 4, r - 7, x - 4, r + 7, tint(muted, 0.45));
  if (!v.touch) keycap(p, daylight ? "N" : "B", x + 18, r);
  const caption = daylight ? "时段" : "气象";
  p.label(caption, x + start, r, 13, muted, "left", 0.6);
  p.label(name, x + start + 36, r, 14, amount < 1 ? honey : white, "left", 0.7);
  if (w > 135 || v.touch) p.mark("forward", x + w - 14, r, 11, muted);
  if (amount < 1) p.rect(x + start, y + h - 6, 66 * amount, 1.5, honey);
}
export function choices(p: Pen, v: View, state: Screen, controls: Button[]) {
  const [start, roam, map] = controls;
  launch(p, start, v.touch);
  const { x, y, width: w, height: h } = roam;
  const mid = y + h / 2;
  p.rect(x, y, w, h, tint(night, 0.65), 3);
  p.stroke(x, y, w, h, tint(white, 0.53), 3);
  p.mark("wing", x + 22, mid, 18);
  p.label("自由飞行", x + 39, mid - 0.5, w < 146 ? 14.5 : 16.5, white, "left", 1);
  if (!v.touch) keycap(p, "T", x + w - 24, mid);
  const py = map.y + map.height * 0.5;
  p.mark("map", map.x + 10, py, 17, muted);
  p.label("航图", map.x + 27, py, 14, white, "left", 1.3);
  if (!v.touch) keycap(p, "M", map.x + 73, py);
  for (const t of controls.slice(3)) {
    if (t.action !== "scope" && t.action !== "tour") {
      climate(p, v, state, t);
      continue;
    }
    const center = t.y + t.height / 2;
    p.rect(t.x, t.y, t.width, t.height, tint(night, 0.64), 4);
    const tour = t.action === "tour";
    p.mark(tour ? "go" : "scope", t.x + 18, center, 18, tour ? honey : aqua);
    p.label(tour ? "全域巡览" : "机载分析", t.x + 34, center, 14, white, "left", 0.9);
    if (t.width > 115 && !v.touch) keycap(p, tour ? "J" : "K", t.x + t.width - 18, center);
  }
}
function shade(p: Pen, { w, h, portrait: v }: View) {
  if (v) {
    p.gradient(0, 0, w, h * 0.43, tint(black, 0.93), tint(black, 0), "vertical");
    p.gradient(0, h * 0.56, w, h * 0.44, tint(black, 0), tint(black, 0.94), "vertical");
  } else {
    p.gradient(0, 0, w * 0.53, h, tint(black, 0.935));
    p.gradient(0, 0, w * 0.44, h, tint(night, 0.82));
    p.gradient(0, h * 0.79, w, h * 0.21, tint(black, 0), tint(black, 0.69), "vertical");
  }
}
export function title(p: Pen, v: View, state: Screen, controls: Button[]) {
  const { w, h, portrait, compact, start: x } = v;
  shade(p, v);
  const small = compact || portrait;
  const logoWidth = portrait
    ? Math.min(w - 2 * x, 387)
    : compact
      ? Math.min(341, w * 0.35)
      : Math.min(495, w * 0.35);
  const y = portrait ? h * 0.186 : compact ? h * 0.315 : h * 0.34;
  const monogram = y - logoWidth * 0.162;
  const r = small ? 16 : 23.5;
  eclipse(p, x + r, monogram, r, state.time);
  p.code("MERIDIAN", x + r * 2 + 16, monogram, small ? 12 : 15.5, white, "left", 0.18);
  p.code("//", x + r * 2 + (small ? 108 : 135), monogram, small ? 12 : 15.5, accent);
  p.code(
    "HR-07",
    x + r * 2 + (small ? 139 : 174),
    monogram,
    small ? 12 : 15.5,
    honey,
    "left",
    0.18,
  );
  p.logo(x, y, logoWidth);
  const yy = y + logoWidth * 0.132;
  p.label("日冕荒原", x, yy, small ? 22.8 : 32, white, "left", small ? 8 : 12, 600);
  const line = x + (small ? 136 : 191);
  p.line(line, yy, x + logoWidth - 84, yy, tint(white, 0.42));
  p.rect(x + logoWidth - 83, yy - 12, 90, 24, tint(night, 0.77), 2);
  p.code("32×32 KM", x + logoWidth - 1, yy, small ? 12 : 14, honey, "right", 0.066);
  const top = controls[0].y;
  const text = portrait ? top - 26 : (top + yy + 7) * 0.5;
  p.label(
    "连接六座观测站，追上掠过盐湖的月影。",
    x,
    text,
    small ? 14 : 17,
    white,
    "left",
    small ? 0.32 : 1.1,
    500,
    logoWidth,
  );
  choices(p, v, state, controls);
  if (!portrait && !compact) {
    p.line(w - v.edge - 77, h - 57, w - v.edge - 77, h - 45, tint(white, 0.62));
    p.code("512 M", w - v.edge, h - 51, 15, honey, "right");
    p.label("南岸起降港", w - v.edge - 93, h - 51, 15, white, "right", 1.6);
  }
}
export function pause(p: Pen, v: View, state: Screen, buttons: Button[]) {
  const { w, h, start: x, compact, portrait } = v;
  const y = buttons[0].y;
  const small = compact || portrait;
  p.rect(0, 0, w, h, tint(black, 0.69));
  p.code("HR-07  /  HOLD", x, small ? y - 189 : y - 289, 14, honey, "left", 0.16);
  p.label("飞行暂停", x, small ? y - 143 : y - 222, small ? 32 : 47, white, "left", 6);
  const lines = state.touch
    ? ["左侧升降和转弯　右侧控制推进", "接近站台后按住扫描键", "拖动环视　按引导返回航线"]
    : [
        "W 推进　S 悬停　A D 转弯　Shift 加速",
        "Q E 升降　方向键俯仰　空格 扫描",
        "F 引导　M 航图　H 隐藏界面　拖动环视",
      ];
  for (const [i, line] of lines.entries())
    p.label(line, x, y - (3 - i) * (small ? 29 : 40) - 12, small ? 14 : 17, white);
  for (const t of buttons) {
    if (t.action === "sun" || t.action === "weather") {
      climate(p, v, state, t);
      continue;
    }
    const cyan = t.action === "pause";
    const names: Partial<Record<Key, string>> = {
      pause: "继续飞行",
      recover: "复位",
      camera: "机位",
      assist: "避障",
      restart: "重置",
      hud: "仪表",
    };
    const name = names[t.action] ?? "";
    p.rect(t.x, t.y, t.width, t.height, cyan ? accent : tint(white, 0.145), 3);
    p.label(
      name,
      t.x + t.width / 2,
      t.y + t.height / 2,
      cyan ? 18 : 14,
      cyan ? black : white,
      "center",
      1.5,
    );
  }
}
export function report(p: Pen, v: View, state: Screen, buttons: Button[]) {
  const { h, start: x, portrait, compact } = v;
  const s = state.session;
  const grade = score(s);
  const small = compact || portrait;
  const start = buttons[0];
  const span = start.width + buttons[1].width + 10;
  shade(p, v);
  const y = portrait ? h * 0.13 : compact ? h * 0.168 : h * 0.239;
  p.code("HR-07  /  FIELD LOG", x, y, small ? 13 : 16, honey, "left", 0.12);
  p.label("观测完成", x, y + (small ? 44 : 65), small ? 34 : 46, white, "left", 5);
  p.code(grade.grade, x + span, y + (small ? 27 : 48), small ? 65 : 93, accent, "right");
  const rows = [
    ["总里程", `${(s.distance / 1000).toFixed(2)} KM`],
    ["低空飞行", `${(s.low / 1000).toFixed(2)} KM`],
    ["航标", `${s.contacts} / ${gates}`],
    ["评分", String(grade.total)],
  ];
  const pitch = small ? 32 : 41;
  for (const [i, [title, value]] of rows.entries()) {
    const line = start.y - (4 - i) * pitch - 8;
    p.line(x, line - pitch / 2, x + span, line - pitch / 2, tint(white, 0.23));
    p.label(title, x, line, small ? 14 : 16, muted);
    p.code(value, x + span, line, small ? 16 : 21, i === 3 ? aqua : white, "right");
  }
  choices(p, v, state, buttons);
}
