import type { Color, Sprite, SpriteBatch, SpriteTextures } from "@crystal/2d";
import type { TextAtlas } from "@crystal/2d/ui";
import { VectorPaint } from "@crystal/2d/vector";
import { art, type Icon } from "./symbols.ts";

export type { Color, Icon };
export const white: Color = [1, 0.977, 0.914, 1],
  night: Color = [0.025, 0.056, 0.071, 1],
  black: Color = [0.012, 0.023, 0.034, 1],
  muted: Color = [0.68, 0.767, 0.778, 1],
  accent: Color = [1, 0.496, 0.174, 1],
  honey: Color = [1, 0.716, 0.376, 1],
  aqua: Color = [0.47, 0.969, 0.955, 1];
export const tint = (color: Color, alpha: number): Color => [color[0], color[1], color[2], alpha];
export const full = Math.PI * 2;
type Align = "left" | "center" | "right";
const left = (x: number, w: number, align: Align) =>
  x - (align === "left" ? 0 : align === "right" ? w : w * 0.5);
const sans = '"Noto Sans CJK SC","PingFang SC","Microsoft YaHei",Arial,sans-serif';
const mono = '"SFMono-Regular","DejaVu Sans Mono",Consolas,monospace';

export class Pen {
  readonly list: Sprite[] = [];
  private readonly paint;
  private readonly symbols;
  private readonly text: TextAtlas;
  constructor(batch: SpriteBatch, images: SpriteTextures, text: TextAtlas) {
    this.paint = new VectorPaint(batch);
    this.symbols = art(images);
    this.text = text;
  }
  rect(
    x: number,
    y: number,
    width: number,
    height: number,
    color: Color,
    radius = 0,
    rotation = 0,
    layer = 1,
  ) {
    if (width > 0 && height > 0)
      this.list.push({ x, y, width, height, color, radius, rotation, layer });
  }
  stroke(
    x: number,
    y: number,
    width: number,
    height: number,
    color: Color,
    radius = 0,
    strokeWidth = 1,
  ) {
    this.list.push({
      x,
      y,
      width,
      height,
      color: tint(color, 0),
      stroke: color,
      strokeWidth,
      radius,
      layer: 2,
    });
  }
  disk(x: number, y: number, r: number, color: Color) {
    this.rect(x - r, y - r, 2 * r, 2 * r, color, r);
  }
  line(x: number, y: number, a: number, b: number, c: Color, size = 1) {
    const length = Math.hypot(a - x, b - y);
    this.rect(
      (x + a - length) * 0.5,
      (y + b - size) * 0.5,
      length,
      size,
      c,
      size * 0.5,
      Math.atan2(b - y, a - x),
    );
  }
  gradient(
    x: number,
    y: number,
    width: number,
    height: number,
    from: Color,
    to = tint(from, 0),
    axis: "horizontal" | "vertical" | "radial" = "horizontal",
    layer = 0,
  ) {
    this.list.push({ ...this.paint.gradient({ x, y, width, height }, from, to, axis), layer });
  }
  arc(
    x: number,
    y: number,
    radius: number,
    thickness: number,
    from: Color,
    start = 0,
    sweep = full,
    segments = 1,
    gap = 0,
    to = from,
  ) {
    if (Math.abs(sweep) > 0.0001)
      this.list.push({
        ...this.paint.arc({ x, y, radius, thickness, start, sweep, segments, gap, from, to }),
        layer: 2,
      });
  }
  mark(id: Icon, x: number, y: number, size: number, color = white, rotation = 0) {
    this.list.push({
      ...this.symbols.icons.icon(id, x - size * 0.5, y - size * 0.5, size),
      color,
      rotation,
      layer: 3,
      mask: true,
    });
  }
  logo(x: number, y: number, width: number) {
    const texture = this.symbols.wordmark,
      height = (width * texture.height) / texture.width;
    this.list.push({
      x,
      y: y - height / 2,
      width,
      height,
      texture,
      color: white,
      layer: 3,
      mask: true,
    });
  }
  label(
    value: string,
    x: number,
    y: number,
    height: number,
    color = white,
    align: Align = "left",
    space = 0,
    weight = 600,
    max = Infinity,
  ) {
    const size = height > 33 ? 46 : height > 18 ? 24 : 17;
    const s = this.text.label(value, 0, 0, {
      size,
      color,
      weight,
      font: sans,
      letterSpacing: (space * size) / height,
    });
    const k = Math.min(height / size, max / s.width);
    s.width *= k;
    s.height *= k;
    s.x = left(x, s.width, align);
    s.y = y - s.height / 2;
    s.layer = 4;
    this.list.push(s);
    return s.width;
  }
  code(
    value: string,
    x: number,
    y: number,
    height: number,
    color = white,
    align: Align = "left",
    space = 0.035,
  ) {
    const size = height > 31 ? 48 : 20,
      advance = 0.609 + space;
    const width = (advance * value.length - space) * height;
    let at = left(x, width, align);
    for (const c of value) {
      if (c !== " ") {
        const s = this.text.label(c, 0, 0, { size, color, weight: 600, font: mono });
        const k = height / size;
        s.height *= k;
        s.width *= k;
        s.x = at + (0.609 * height - s.width) * 0.5;
        s.y = y - s.height / 2;
        s.layer = 4;
        this.list.push(s);
      }
      at += advance * height;
    }
    return width;
  }
}
