import type { Color, Sprite, SpriteBatch, SpriteTextures } from "@crystal/2d";
import type { TextAtlas } from "@crystal/2d/ui";
import { type Arc, VectorPaint } from "@crystal/2d/vector";
import { digitSheet, type Icon, icons, mapSheet, wordmark } from "./marks.ts";

export type { Color, Icon };
export const navy: Color = [0.028, 0.054, 0.132, 1];
export const ink: Color = [0.012, 0.026, 0.072, 1];
export const ivory: Color = [1, 0.987, 0.917, 1];
export const lime: Color = [0.818, 1, 0.161, 1];
export const fire: Color = [1, 0.284, 0.096, 1];
export const cloud: Color = [0.755, 0.827, 0.884, 1];
export const clear: Color = [0.022, 0.041, 0.11, 0];
export const tint = (color: Color, alpha: number): Color => [color[0], color[1], color[2], alpha];
// Sample alpha over one native pixel when large glyph masks shrink down to a timer cell.
const maskFilter = /* wgsl */ `
fn shade(texel:vec4f,uv:vec2f,tint:vec4f,source:vec4f)->vec4f{
  let size=vec2f(textureDimensions(atlas));
  let pos=(source.xy+uv*source.zw)/size;
  let x=dpdx(pos);
  let y=dpdy(pos);
  if(max(length(x*size),length(y*size))<1.46){return tint*texel;}
  var alpha=0.;
  for(var i=0;i<4;i++){
    for(var j=0;j<4;j++){
      let q=pos+x*(f32(i)*.25-.375)+y*(f32(j)*.25-.375);
      let local=clamp(q,(source.xy+.5)/size,(source.xy+source.zw-.5)/size);
      alpha+=textureSampleLevel(atlas,sampling,local,0.).a;
    }
  }
  return vec4f(tint.rgb,tint.a*alpha/16.);
}
`;
type Align = "left" | "center" | "right";
const shift = (align: Align, width: number) =>
  align === "right" ? width : align === "center" ? width * 0.5 : 0;
const advance = (c: string) => (".:".includes(c) ? 0.259 : c === "/" ? 0.53 : 0.691);
const skew = (y: number, amount: number) => [1, 0, -amount, 1, y * amount, 0] as const;

export class Pen {
  readonly list: Sprite[] = [];
  readonly atlas: TextAtlas;
  readonly logo: GPUTexture;
  readonly route: GPUTexture;
  private readonly mask: GPURenderPipeline;
  private readonly numbers;
  private readonly glyphs;
  private readonly paint: VectorPaint;
  constructor(batch: SpriteBatch, textures: SpriteTextures, atlas: TextAtlas) {
    this.atlas = atlas;
    this.mask = batch.material(maskFilter);
    this.paint = new VectorPaint(batch);
    this.numbers = digitSheet(textures);
    this.glyphs = icons(textures);
    this.logo = wordmark(textures);
    this.route = mapSheet(textures);
  }
  fade(
    x: number,
    y: number,
    width: number,
    height: number,
    from: Color,
    to = clear,
    axis: "vertical" | "horizontal" | "radial" = "horizontal",
  ) {
    this.list.push(this.paint.gradient({ x, y, width, height }, from, to, axis));
  }
  rect(x: number, y: number, width: number, height: number, color: Color, radius = 0) {
    if (width > 0 && height > 0) this.list.push({ x, y, width, height, color, radius });
  }
  slash(x: number, y: number, width: number, height: number, color: Color, angle = 0.198) {
    this.list.push({
      x,
      y,
      width,
      height,
      color,
      radius: 0.87,
      transform: skew(y + height / 2, angle),
    });
  }
  disk(x: number, y: number, r: number, color: Color) {
    this.rect(x - r, y - r, r * 2, r * 2, color, r);
  }
  arc(style: Arc) {
    this.list.push(this.paint.arc(style));
  }
  mark(id: Icon, x: number, y: number, size: number, color = ivory, rotation = 0) {
    const s = this.glyphs.icon(id, x - size / 2, y - size / 2, size);
    s.color = color;
    s.rotation = rotation;
    s.layer = 2;
    this.list.push(s);
  }
  brand(x: number, y: number, width: number, color = ivory) {
    this.list.push({
      x,
      y,
      width,
      height: (width * 208) / 1432,
      texture: this.logo,
      material: this.mask,
      data: [0, 0, this.logo.width, this.logo.height],
      color,
      mask: true,
    });
  }
  text(
    text: string,
    x: number,
    y: number,
    height: number,
    color = ivory,
    align: Align = "left",
    spacing = 0,
    slant = 0,
    limit = Infinity,
  ) {
    const size = height >= 45 ? 75 : height >= 24 ? 29 : 20;
    const s = this.atlas.label(text, 0, 0, {
      font: "Arial, sans-serif",
      weight: 700,
      size,
      letterSpacing: (spacing * size) / 20,
      color,
    });
    s.layer = 4;
    const scale = Math.min(height / size, limit / s.width);
    s.width *= scale;
    s.height *= scale;
    s.x = x - shift(align, s.width);
    s.y = y - s.height * 0.5;
    if (slant) s.transform = skew(y, slant);
    this.list.push(s);
    return s.width;
  }
  digits(
    value: number | string,
    x: number,
    y: number,
    height: number,
    color = ivory,
    align: Align = "left",
    ratio = 1,
  ) {
    const valueText = String(value),
      step = height * ratio;
    let width = 0;
    for (const ch of valueText) width += advance(ch) * step;
    let left = x - shift(align, width);
    const transform = skew(y, 0.144);
    for (const ch of valueText) {
      const source = this.numbers.shapes.get(ch);
      if (source)
        this.list.push({
          x: left,
          y: y - height * 0.52,
          width: (step * 144) / 184,
          height: (height * 192) / 184,
          texture: this.numbers.texture,
          material: this.mask,
          data: [source.x, source.y, source.width, source.height],
          layer: 3,
          source,
          color,
          mask: true,
          transform,
        });
      left += advance(ch) * step;
    }
    return width;
  }
}
