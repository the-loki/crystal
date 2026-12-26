import type { Color, Sprite, SpriteBatch } from "./batch.ts";
import type { Circle, Rect } from "./scene.ts";
import type { SpriteTextures } from "./textures.ts";

export interface Arc extends Circle {
  start: number;
  sweep: number;
  thickness: number;
  progress?: number;
  segments?: number;
  gap?: number;
  from: Color;
  to?: Color;
}

const shade = `
fn shade(texel:vec4f, uv:vec2f, colors:vec4f, data:vec4f)->vec4f{
  let p=uv*2.-1.;
  let radius=length(p);
  let aa=max(fwidth(radius)*.5,1e-5);
  let first=floor(colors/256.);
  let last=colors-first*256.;
  if(data.y==0.){
    let at=select(dot(uv,data.zw),min(radius,1.),data.x>0.);
    return mix(first,last,at)/255.;
  }
  let band=radius-1.+data.x;
  var d=max(radius-1.,select(-1.,-band,data.x<1.));
  if(d>aa || data.z<=0.){return vec4f(0.);}
  let span=abs(data.y);
  let angle=atan2(p.y*sign(data.y),select(p.x,1e-6,radius<1e-6))+span*.5;
  let t=angle/span;
  let count=floor(data.w);
  let gap=fract(data.w);
  if(span*data.z<6.283185){d=max(d,max(-angle,angle-span*data.z)*radius);}
  if(gap>0.){
    let dash=abs(fract(t*count)-.5)-.5*(1.-gap);
    d=max(d,dash*span*radius/count);
  }
  let fill=mix(first,last,clamp(t,0.,1.))/255.;
  return vec4f(fill.rgb,fill.a*(1.-smoothstep(-aa,aa,d)));
}
`;

function pair(a: number, b: number) {
  if (!(a >= 0 && a <= 1 && b >= 0 && b <= 1)) throw RangeError("Expected normalized colors");
  return Math.round(a * 255) * 256 + Math.round(b * 255);
}

// Two RGBA8 colors fit exactly in an existing float4 attribute.
function colors(a: Color, b: Color): Color {
  return [pair(a[0], b[0]), pair(a[1], b[1]), pair(a[2], b[2]), pair(a[3], b[3])];
}

export class VectorPaint {
  #material: GPURenderPipeline;
  constructor(batch: SpriteBatch) {
    this.#material = batch.material(shade);
  }
  gradient(
    rect: Rect,
    from: Color,
    to: Color,
    axis: "horizontal" | "vertical" | "radial" = "horizontal",
  ): Sprite {
    return {
      ...rect,
      color: colors(from, to),
      material: this.#material,
      data:
        axis === "horizontal" ? [0, 0, 1, 0] : axis === "vertical" ? [0, 0, 0, 1] : [1, 0, 0, 0],
    };
  }
  arc({
    x,
    y,
    radius,
    thickness,
    start,
    sweep,
    from,
    to = from,
    progress = 1,
    segments = 1,
    gap = 0,
  }: Arc): Sprite {
    if (
      !Number.isFinite(x + y + start + radius) ||
      !(radius > 0 && thickness > 0 && thickness <= radius) ||
      !(Math.abs(sweep) > 0 && Math.abs(sweep) <= Math.PI * 2) ||
      !Number.isFinite(progress) ||
      !Number.isInteger(segments) ||
      segments < 1 ||
      segments > 2048 ||
      !(gap >= 0 && gap <= 0.99)
    )
      throw RangeError("Invalid arc");
    return {
      x: x - radius,
      y: y - radius,
      width: 2 * radius,
      height: 2 * radius,
      rotation: start + sweep * 0.5,
      color: colors(from, to),
      data: [thickness / radius, sweep, Math.max(0, Math.min(1, progress)), segments + gap],
      material: this.#material,
    };
  }
}

type Icon = string | ((ctx: OffscreenCanvasRenderingContext2D) => void);
export function iconAtlas<Name extends string>(
  textures: SpriteTextures,
  icons: Record<Name, Icon>,
  density = 2,
) {
  const ids = Object.keys(icons) as Name[];
  if (!ids.length || !Number.isFinite(density) || density <= 0)
    throw RangeError("Expected icons and a positive density");
  const size = Math.ceil(density * 24);
  const stride = size + 2;
  const cols = Math.ceil(Math.sqrt(ids.length));
  const regions = new Map<Name, Rect>();
  const texture = textures.paint(
    "Vector icons",
    cols * stride,
    Math.ceil(ids.length / cols) * stride,
    (ctx) => {
      for (const [index, id] of ids.entries()) {
        const draw = icons[id];
        const x = (index % cols) * stride + 1,
          y = Math.floor(index / cols) * stride + 1;
        regions.set(id, { x, y, width: size, height: size });
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(size / 24, size / 24);
        ctx.beginPath();
        ctx.rect(0, 0, 24, 24);
        ctx.clip();
        ctx.beginPath();
        ctx.fillStyle = ctx.strokeStyle = "#fff";
        if (typeof draw === "string") ctx.fill(new Path2D(draw));
        else draw(ctx);
        ctx.restore();
      }
    },
  );
  return {
    texture,
    icon(id: Name, x: number, y: number, side = 24): Sprite {
      const source = regions.get(id);
      if (!source) throw Error("Unknown icon");
      return { x, y, width: side, height: side, texture, source: { ...source } };
    },
  };
}
