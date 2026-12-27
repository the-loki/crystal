import type { Color, Sprite, SpriteBatch, SpriteTextures } from "@crystal/2d";
import type { TextAtlas } from "@crystal/2d/ui";
import { VectorPaint } from "@crystal/2d/vector";
import { brush, clockFace, type Icon, symbols } from "./emblems.ts";
import { wordmark } from "./title.ts";

export type { Color, Icon };
export const ink: Color = [0.013, 0.052, 0.062, 1],
  deep: Color = [0.021, 0.128, 0.135, 1];
export const bone: Color = [1, 0.964, 0.842, 1],
  gold: Color = [0.956, 0.789, 0.523, 1],
  bronze: Color = [0.581, 0.388, 0.203, 1];
export const jade: Color = [0.477, 1, 0.883, 1],
  rose: Color = [0.957, 0.348, 0.248, 1];
export const tint = (color: Color, alpha: number): Color => [
  color[0],
  color[1],
  color[2],
  Math.max(0, Math.min(1, alpha)),
];
export const turn = Math.PI * 2;
type Align = "left" | "center" | "right";

// Average the alpha footprint of small stamped symbols in physical pixels.
const coverage = `
fn shade(texel:vec4f,uv:vec2f,tint:vec4f,data:vec4f)->vec4f{
  let px=uv*data.zw;
  let dx=dpdx(px);
  let dy=dpdy(px);
  if(max(length(dx),length(dy))<1.48){return texel*tint;}
  let size=vec2f(textureDimensions(atlas));
  var color=vec4f(0.);
  for(var i=-1;i<=1;i++){
    for(var j=-1;j<=1;j++){
      let q=clamp(px+(f32(i)*dx+f32(j)*dy)/3.,vec2f(.5),data.zw-.5);
      let tap=textureSampleLevel(atlas,sampling,(data.xy+q)/size,0.);
      color+=vec4f(tap.rgb*tap.a,tap.a);
    }
  }
  return vec4f(color.rgb/max(color.a,1e-6),color.a/9.)*tint;
}`;

const enamel = `
fn shade(texel:vec4f,uv:vec2f,tint:vec4f,data:vec4f)->vec4f{
 let aspect=data.y;
 let x=uv.x;
 let y=uv.y;
 let d=min(.5-abs(y-.5),(.5-abs(x-.5))*aspect-.92*abs(y-.5));
 let px=max(.5*fwidth(d),.00001);
 let end=clamp(data.x,0.,1.);
 let pos=(end-x)*aspect;
 let light=.68+.26*sin(y*4.)-.22*y+.18*pow(y,4.);
 let grain=.024*sin(x*453.+y*6.)+.012*sin(x*135.-y*33.);
 let notch=1.-smoothstep(.01,.065,abs(fract(x*data.z+.5)-.5));
 let edge=1.-smoothstep(.035,.072,d);
 let gold=mix(vec3f(.49,.31,.15),vec3f(1.,.86,.57),.5+.5*cos(y*6.28));
 var color=tint.rgb*(light+grain)+.24*vec3f(1.,.9,.85)*(1.-smoothstep(.2,.47,y));
 color+=vec3f(.58,.64,.54)*exp(-abs(pos)*5.);
 color*=1.-.33*notch*(1.-smoothstep(.15,.48,y));
 color=mix(vec3f(.026,.072,.069),color,smoothstep(-px,px,pos));
 color=mix(color,vec3f(.086,.05,.03),1.-smoothstep(.065,.16,d));
 color=mix(color,gold,edge);
 return vec4f(color,smoothstep(-px,px,d)*tint.a);
}`;

export class Paint {
  readonly list: Sprite[] = [];
  readonly logo: GPUTexture;
  readonly wheel: GPUTexture;
  readonly stroke: GPUTexture;
  readonly vector: VectorPaint;
  private readonly atlas: TextAtlas;
  private menu = "";
  private readonly icons;
  private readonly filter: GPURenderPipeline;
  private readonly enamel: GPURenderPipeline;
  constructor(batch: SpriteBatch, textures: SpriteTextures, text: TextAtlas) {
    this.atlas = text;
    this.vector = new VectorPaint(batch);
    this.filter = batch.material(coverage);
    this.enamel = batch.material(enamel);
    this.icons = symbols(textures);
    this.logo = wordmark(textures);
    this.wheel = clockFace(textures);
    this.stroke = brush(textures);
  }
  meter(
    x: number,
    y: number,
    width: number,
    height: number,
    value: number,
    color: Color,
    segments = 1,
  ) {
    this.list.push({
      x,
      y: y - height * 0.5,
      width,
      height,
      material: this.enamel,
      color,
      data: [value, width / height, segments, 0],
    });
  }
  begin(menu: string) {
    this.list.length = 0;
    if (this.menu !== menu || this.atlas.entries >= (menu === "play" ? 19 : 45)) this.atlas.clear();
    this.menu = menu;
  }
  rect(x: number, y: number, width: number, height: number, color: Color, radius = 0) {
    if (width > 0 && height > 0) this.list.push({ x, y, width, height, color, radius });
  }
  line(x1: number, y1: number, x2: number, y2: number, color: Color, weight = 1) {
    const w = Math.hypot(x2 - x1, y2 - y1);
    this.list.push({
      x: (x1 + x2 - w) * 0.5,
      y: (y1 + y2 - weight) * 0.5,
      width: w,
      height: weight,
      color,
      rotation: Math.atan2(y2 - y1, x2 - x1),
      radius: weight * 0.45,
    });
  }
  diamond(x: number, y: number, r: number, color: Color) {
    this.list.push({
      x: x - r * 0.7,
      y: y - r * 0.7,
      width: r * 1.4,
      height: r * 1.4,
      color,
      rotation: Math.PI / 4,
      radius: r * 0.06,
    });
  }
  fade(
    x: number,
    y: number,
    width: number,
    height: number,
    a: Color,
    b: Color,
    axis: "horizontal" | "vertical" | "radial" = "horizontal",
  ) {
    this.list.push(this.vector.gradient({ x, y, width, height }, a, b, axis));
  }
  glow(x: number, y: number, rx: number, ry: number, color: Color) {
    this.fade(x - rx, y - ry, rx * 2, ry * 2, color, tint(color, 0), "radial");
  }
  arc(
    x: number,
    y: number,
    radius: number,
    thickness: number,
    from: Color,
    progress = 1,
    to = from,
    start = -Math.PI / 2,
  ) {
    this.list.push(
      this.vector.arc({ x, y, radius, thickness, from, to, start, sweep: turn, progress }),
    );
  }
  art(
    texture: GPUTexture,
    x: number,
    y: number,
    width: number,
    height: number,
    color: Color,
    rotation = 0,
  ) {
    const s: Sprite = {
      x: x - width / 2,
      y: y - height / 2,
      width,
      height,
      texture,
      color,
      rotation,
    };
    if (texture === this.wheel || texture === this.logo) {
      s.data = [0, 0, texture.width, texture.height];
      s.material = this.filter;
      s.mask = texture === this.wheel;
    }
    this.list.push(s);
  }
  ink(x: number, y: number, w: number, h: number, color: Color, angle = 0) {
    this.art(this.stroke, x, y, w, h, color, angle);
  }
  icon(name: Icon, x: number, y: number, size: number, color: Color = bone, rotation = 0) {
    const s = this.icons.icon(name, x - size / 2, y - size / 2, size);
    const r = s.source;
    if (r) s.data = [r.x, r.y, r.width, r.height];
    s.color = color;
    s.material = this.filter;
    s.mask = true;
    s.layer = 3;
    s.rotation = rotation;
    this.list.push(s);
  }
  text(
    value: string,
    x: number,
    y: number,
    size: number,
    color = bone,
    align: Align = "center",
    space = 0,
    limit = Infinity,
    sans = false,
  ) {
    const em = value.length > 22 ? 13.5 : sans ? 17 : size > 28 ? 54 : 22;
    const label = this.atlas.label(value, 0, 0, {
      font: sans ? "Arial, sans-serif" : "Georgia, 'Times New Roman', serif",
      size: em,
      weight: sans ? 600 : 500,
      color,
      letterSpacing: (space * em) / size,
    });
    const scale = Math.min(size / em, limit / label.width);
    label.width *= scale;
    label.height *= scale;
    label.x = x - label.width * (align === "right" ? 1 : align === "center" ? 0.5 : 0);
    label.y = y - label.height * 0.5;
    const region = label.source;
    if (region) label.data = [region.x, region.y, region.width, region.height];
    label.material = this.filter;
    label.layer = 4;
    this.list.push(
      { ...label, color: tint(ink, 0.67 * color[3]), y: label.y + Math.max(0.9, size / 22) },
      label,
    );
    return label.width;
  }
}
