import { detail } from "./detail.ts";

function quad(fields = "") {
  return /* wgsl */ `
struct Vertex {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
}
@vertex fn fullscreen(@builtin(vertex_index) index:u32)->Vertex {
  let uv=vec2f(f32((index<<1u)&2u),f32(index&2u));
  return Vertex(vec4f(uv*vec2f(2.0,-2.0)+vec2f(-1.0,1.0),0.0,1.0),uv);
}
struct Controls {
  grade: vec4f,
  detail: vec4f,
  effects: vec4f,
  ${fields}
}
@group(0) @binding(0) var image:texture_2d<f32>;
@group(0) @binding(1) var linear:sampler;
@group(0) @binding(2) var<uniform> settings:Controls;

fn fetch(uv:vec2f)->vec3f {
  return textureSampleLevel(image,linear,uv,0.0).rgb;
}

fn luminance(rgb:vec3f)->f32 {
  return dot(rgb,vec3f(0.2126,0.7152,0.0722));
}
`;
}

export const bloom =
  quad() +
  /* wgsl */ `
fn bright(color:vec3f)->vec3f {
  let peak=max(color.r,max(color.g,color.b));
  let threshold=settings.effects.y;
  let knee=0.12;
  let x=clamp(peak-threshold+knee,0.0,2.0*knee);
  let signal=max(peak-threshold,x*x/(4.0*knee));
  return color*signal/max(peak,0.00001);
}
@fragment fn extract(v:Vertex)->@location(0) vec4f {
  let offset=0.5/vec2f(textureDimensions(image));
  let flip=offset*vec2f(1,-1);
  let glow=bright(fetch(v.uv-offset))+bright(fetch(v.uv+offset))
    +bright(fetch(v.uv-flip))+bright(fetch(v.uv+flip));
  return vec4f(0.25*glow,1.0);
}
@fragment fn reduce(v:Vertex)->@location(0) vec4f {
  let texel=1.0/vec2f(textureDimensions(image));
  let dx=vec2f(texel.x,0.0);
  let dy=vec2f(0.0,texel.y);
  let sides=fetch(v.uv+dx)+fetch(v.uv-dx)+fetch(v.uv+dy)+fetch(v.uv-dy);
  let corners=fetch(v.uv+dx+dy)+fetch(v.uv-dx-dy)+fetch(v.uv+dx-dy)+fetch(v.uv-dx+dy);
  return vec4f((4.0*fetch(v.uv)+2.0*sides+corners)/16.0,1.0);
}
`;

const standard = /* wgsl */ `
fn grade(color:vec3f,uv:vec2f,position:vec2f)->vec3f {
  let exposure=settings.grade.x;
  let saturation=settings.grade.y;
  let contrast=settings.grade.z;
  let kelvin=settings.grade.w;
  let balanced=color*exposure*vec3f(1.0+kelvin,1.0,1.0-kelvin);
  let chroma=mix(vec3f(luminance(balanced)),balanced,saturation);
  let p=2.0*uv-1.0;
  let falloff=1.0-settings.effects.z*smoothstep(0.12,2.0,dot(p,p));
  let x=max(((chroma-0.18)*contrast+0.18)*falloff,vec3f(0.0));
  if(sceneHDR){return saturate((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14));}
  return saturate(x);
}
`;

export function composite(grade?: string) {
  return (
    quad(grade ? "film:FilmSettings," : "") +
    detail +
    (grade ?? standard) +
    /* wgsl */ `
@group(0) @binding(3) var closeGlow:texture_2d<f32>;
@group(0) @binding(4) var midGlow:texture_2d<f32>;
@group(0) @binding(5) var farGlow:texture_2d<f32>;
override hardwareSRGB:bool;
fn encode(x:vec3f)->vec3f {
  if(hardwareSRGB){return x;}
  return select(1.055*pow(x,vec3f(1.0/2.4))-0.055,12.92*x,x<=vec3f(0.0031308));
}
@fragment fn compose(v:Vertex)->@location(0) vec4f{
  var color=resolve(v.uv);
  if(settings.effects.x>0.0){
    let near=textureSampleLevel(closeGlow,linear,v.uv,0.0).rgb;
    let middle=textureSampleLevel(midGlow,linear,v.uv,0.0).rgb;
    let far=textureSampleLevel(farGlow,linear,v.uv,0.0).rgb;
    color+=settings.effects.x*(0.45*near+0.35*middle+0.20*far);
  }
  return vec4f(encode(grade(color,v.uv,v.position.xy)),1.0);
}
`
  );
}
