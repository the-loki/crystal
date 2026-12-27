import { weather } from "../atmosphere/weather.ts";
import { cloudDensity, cloudField } from "./density.ts";
import { stormShape } from "./storm.ts";

const projection = /* wgsl */ `
struct CloudProjection {
 footprint:vec4f,
 slope:vec4f,
 trace:vec4f,
}
`;

export const integrateShadows =
  weather +
  cloudField +
  stormShape +
  cloudDensity +
  projection +
  /* wgsl */ `
@group(0) @binding(0) var<uniform> weather:Weather;
@group(0) @binding(1) var exposureMap:texture_storage_2d<rgba8unorm,write>;
@group(0) @binding(2) var<uniform> sheet:CloudProjection;
@compute @workgroup_size(8,8) fn project(@builtin(global_invocation_id) id:vec3u){
  let size=textureDimensions(exposureMap);
  if(any(id.xy>=size)){return;}
  let uv=(vec2f(id.xy)+.5)/vec2f(size)-.5;
  let delta=sheet.trace.xy+uv/sheet.footprint.z;
  let ray=vec3f(sheet.slope.x,1.,sheet.slope.y);
  let anchor=vec3f(weather.origin.x+delta.x,weather.layer.x,weather.origin.z+delta.y);
  let count=u32(sheet.trace.w);
  let dy=weather.layer.y/f32(count*4u);
  let stride=length(ray)*dy;
  let width=clamp(stride*.28/weather.origin.w,.045,.32);
  var tau=0.;
  var levels=vec4f(1.);
  // The most elevated receivers traverse only the last part of the volume.
  for(var j=4u;j>0u;j--){
    for(var k=0u;k<count;k++){
      let h=(f32(j*count-k)-.5)*dy;
      let point=anchor+ray*h;
      tau+=cloudDensity(point,width)*stride;
    }
    levels[j-1u]=exp(-tau);
  }
  textureStore(exposureMap,id.xy,levels);
}
`;

export function shadowSampling(group: number) {
  return (
    projection +
    /* wgsl */ `
@group(${group}) @binding(24) var solarVeil:texture_2d<f32>;
@group(${group}) @binding(25) var<uniform> sheet:CloudProjection;
@group(${group}) @binding(26) var veilSampler:sampler;
fn sunTransmission(world:vec3f)->f32 {
  if(sheet.trace.z<=0.){return 1.;}
  let p=world*sheet.footprint.w;
  let delta=sheet.slope.z-p.y;
  let h=saturate(-delta*sheet.slope.w);
  let uv=(p.xz+sheet.slope.xy*delta-sheet.footprint.xy)*sheet.footprint.z;
  let edge=max(abs(uv.x),abs(uv.y));
  if(edge>=.5||h>=1.){return 1.;}
  let light=textureSampleLevel(solarVeil,veilSampler,.5+uv,0.);
  let extended=vec4f(light.yzw,1.);
  let layer=h*4.;
  let i=min(u32(layer),3u);
  let transmission=mix(light[i],extended[i],fract(layer));
  let strength=sheet.trace.z*(1.-smoothstep(.44,.5,edge));
  return mix(1.,transmission,strength);
}
`
  );
}
