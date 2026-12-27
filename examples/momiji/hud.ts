import { type Color, type Sprite, SpriteBatch, SpriteTextures } from "@crystal/2d";
import { TextAtlas, type TextStyle, UI } from "@crystal/2d/ui";
import type { Engine, Frame } from "@crystal/engine";
import { showControls } from "@crystal/example-sound";
import { icons } from "./icons.ts";
import { sites } from "./landmarks.ts";
import { layout } from "./layout.ts";
import type { Input, Progress } from "./play.ts";

const paper: Color = [1, 0.956, 0.847, 1];
const gold: Color = [1, 0.794, 0.47, 1];
const line: Color = [0.951, 0.809, 0.562, 0.61];
const shadow: Color = [0.039, 0.081, 0.115, 0.877];
const red: Color = [0.712, 0.155, 0.089, 1];
const serif = '"Noto Serif CJK SC","Songti SC",SimSun,serif';

function panel(sprites: Sprite[], ui: UI, id: string, round = false, selected = false) {
  const area = ui.bounds(id);
  if (!area) throw Error("Missing control");
  const hot = ui.hovered === id || ui.focused === id;
  const fill: Color =
    ui.pressed === id
      ? [0.57, 0.16, 0.057, 0.998]
      : hot
        ? [0.49, 0.21, 0.086, 0.975]
        : selected
          ? [0.155, 0.306, 0.236, 0.91]
          : shadow;
  sprites.push({
    ...area,
    radius: round ? area.height * 0.5 : 6,
    stroke: hot ? gold : line,
    strokeWidth: hot ? 1.7 : 1,
    color: fill,
  });
  return { cx: area.x + area.width * 0.5, cy: area.y + area.height * 0.5, ...area };
}

function meter(sprites: Sprite[], s: Progress, x: number, y: number) {
  const w = 288;
  const a = x - w / 2;
  sprites.push({
    x: a - 1,
    y: y - 2,
    width: w + 2,
    height: 12,
    radius: 6,
    color: shadow,
    stroke: line,
  });
  sprites.push({
    x: a + w * (s.target - s.margin),
    y: y - 6,
    width: w * s.margin * 2,
    height: 20,
    color: gold,
    radius: 4,
  });
  sprites.push({ x: a, y, width: w * s.power, height: 8, color: red, radius: 4 });
  sprites.push({
    x: a + w * s.power - 4,
    y: y - 7,
    width: 8,
    height: 22,
    color: paper,
    stroke: shadow,
    radius: 4,
  });
}

function labels(atlas: TextAtlas, art: ReturnType<typeof icons>, add: Sprite[]) {
  function text(
    label: string,
    x: number,
    y: number,
    size: number,
    color: Color = paper,
    align: TextStyle["align"] = "center",
    classic = false,
    spacing = 0,
  ) {
    const sprite = atlas.label(label, x, y, {
      size,
      weight: classic ? 750 : 600,
      align,
      color,
      font: classic ? serif : "sans-serif",
      letterSpacing: spacing,
    });
    sprite.y -= sprite.height * 0.5;
    add.push(sprite);
  }
  function glyph(name: string, cx: number, cy: number, size: number, color: Color = gold) {
    add.push({
      x: cx - size / 2,
      y: cy - size / 2,
      width: size,
      height: size,
      color,
      texture: art.atlas,
      source: art.rect(name),
      mask: true,
    });
  }
  return { text, glyph };
}
export function interfaceLayer(engine: Engine<Input>) {
  const { device, format } = engine.surface,
    memory = engine.resources;
  const textures = new SpriteTextures(device, memory);
  const art = icons(textures);
  const atlas = new TextAtlas(device, 1536, 2, memory);
  const batch = new SpriteBatch(device, format, "linear", memory);
  const ui = new UI();
  const add: Sprite[] = [];
  const { text, glyph } = labels(atlas, art, add);
  function header(w: number, h: number, s: Progress, pad: number, small: boolean) {
    const top = small ? 96 : 155,
      bottom = small ? 153 : 204;
    add.push({ x: 0, y: 0, width: w, height: top, texture: art.wash });
    add.push({
      x: 0,
      y: h - bottom,
      width: w,
      height: bottom,
      rotation: Math.PI,
      texture: art.wash,
    });
    for (const id of ["home", "light", "photo"]) {
      const { cx, cy } = panel(add, ui, id, true);
      glyph(id === "light" && s.night ? "sun" : id, cx, cy, 24, paper);
    }
    const offset = pad + (small ? 54 : 63);
    const y = pad + 20;
    text("千灯山", offset, y, small ? 26 : 37, paper, "left", true, small ? 1 : 4);
    if (!small) {
      add.push({
        x: offset + 136,
        y: y - 11,
        width: 22,
        height: 24,
        radius: 3,
        color: red,
        stroke: line,
      });
      text("秋", offset + 147, y + 1, 15, paper, "center", true);
      const n = s.lit.filter(Boolean).length;
      const right = w - pad - (showControls() ? 51 : 0);
      glyph("hold", right - 202, y + 1, 24);
      text(`${n} / 3`, right - 155, y + 1, 17, paper, "center", false, 2);
      add.push({ x: right - 115, y: y - 12, width: 1, height: 24, color: line });
    }
  }
  function overview(w: number, top: number, s: Progress, small: boolean) {
    if (s.won) {
      const { cx, cy } = panel(add, ui, "reset");
      glyph("reset", cx - 48, cy, 22);
      text("再游一次", cx + 15, cy, 16);
      text("千 灯 同 辉", w / 2, top - 38, small ? 24 : 36, gold, "center", true, 2);
      return;
    }
    const message = s.lit.some(Boolean) ? "继续点亮余下的祈愿灯" : "选择一处，点亮祈愿灯";
    text(message, w / 2, top - 24, small ? 14 : 16, paper, "center", false, 1);
    for (const [i, site] of sites.entries()) {
      const id = `site${i}`;
      const { cx, cy, x, width } = panel(add, ui, id, false, s.lit[i]);
      glyph(s.lit[i] ? "check" : id, x + (small ? 19 : 28), cy, small ? 22 : 29);
      text(
        site.name,
        cx + (small ? 12 : 0),
        cy,
        small ? 15 : 18,
        paper,
        "center",
        true,
        small ? 0 : 1,
      );
      if (!small) {
        add.push({
          x: x + width - 34,
          y: cy - 11,
          width: 21,
          height: 22,
          radius: 4,
          color: [0, 0, 0, 0.16],
          stroke: line,
        });
        text(String(i + 1), x + width - 23, cy, 12, gold);
      }
    }
  }
  function charge(w: number, top: number, s: Progress) {
    const lit = s.lit[s.selected];
    const { cx, cy } = panel(add, ui, "back");
    glyph("back", cx, cy, 24);
    const box = panel(add, ui, "hold", false, lit);
    glyph(lit ? "check" : "hold", box.cx - 74, box.cy, 26);
    text(
      lit ? "已点亮 · 返回" : s.held ? "到金色处松开" : "按住聚光",
      box.cx + 19,
      box.cy,
      17,
      paper,
      "center",
      true,
    );
    const label = sites[s.selected].name;
    if (!lit) meter(add, s, w / 2, top - 28);
    text(
      lit
        ? `${label} · 灯火已明`
        : s.miss > 0
          ? "再试一次，在金色区间松开"
          : "长按按钮或空格，在金色区间松开",
      w / 2,
      top - (lit ? 29 : 58),
      16,
      paper,
    );
  }
  function draw(frame: Frame, s: Progress) {
    const w = innerWidth,
      h = innerHeight;
    const { small, pad, bottom } = layout(ui, s, w, h);
    add.length = 0;
    if (s.photo) {
      if (ui.focused === "photo" && ui.hovered === "photo") {
        const { cx, cy } = panel(add, ui, "photo", true);
        glyph("photo", cx, cy, 24);
      } else return;
    } else {
      header(w, h, s, pad, small);
      if (s.selected >= 0) charge(w, bottom, s);
      else overview(w, bottom, s, small);
      if (w >= 1050 && h >= 550) {
        text("拖动环顾   ·   滚轮缩放", pad + 2, h - 42, 14, paper, "left");
        text("M   昼夜      P   拍照", w - pad, h - 42, 14, paper, "right");
      }
    }
    batch.render(frame.encoder, frame.view, w, h, add);
  }
  return {
    ui,
    draw,
    destroy() {
      batch.destroy();
      atlas.destroy();
      textures.destroy();
    },
  };
}
