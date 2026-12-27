import { surfaceIds } from "../types.ts";
import type { Variant } from "./pbr.ts";

export function surfaces(custom: string, variant: Variant) {
  return /* wgsl */ `
fn materialVariant()->u32 {return ${variant === "plain" ? "0u" : "u32(maps.controls.w)>>4u"};}
fn hash(p:vec2f)->f32 {
  var q=fract(p.xyx*vec3f(0.1031,0.103,0.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
fn noise(p:vec2f)->f32{
  let f=fract(p);
  let a=f*f*(3.0-2.0*f);
  let i=floor(p);
  let x=mix(hash(i),hash(i+vec2f(1,0)),a.x);
  let y=mix(hash(i+vec2f(0,1)),hash(i+1.0),a.x);
  return mix(x,y,a.y);
}
fn material(f:Fragment)->Surface{
  let uvWidth=fwidth(f.uv);
  let worldDx=dpdx(f.world);
  let worldDy=dpdy(f.world);
  let albedoSample=textureSample(albedoMap,${variant === "plain" ? "mapSampler" : "materialSampler"},f.uv);
  let base=f.color.rgb*albedoSample.rgb;
  var s=Surface(base,unit(f.normal),f.material.x,f.material.y,
    base*f.material.z,f.color.a,albedoSample.a,0.,.1);
  ${
    variant === "plain"
      ? ""
      : `s=applyMaps(f,s);
  s.opacity=coverageAlpha(f.uv,s.opacity${variant === "attributes" ? "*f.opacity" : ""});
  if(s.opacity<maps.emissionCutoff.w){discard;}
  s.coat=maps.coat.x;
  s.coatRoughness=maps.coat.y;`
  }
  let time=frame.eye.w;
  let uv=f.uv;
  let p=f.world.xz+vec2f(f.world.y*0.73,-f.world.y*0.49);
  switch u32(f.material.w) {
    case ${surfaceIds.water}u: {
      let t=time*0.75;
      let r=sin(dot(p,vec2f(1.4,4.6))+t);
      let wave=sin(dot(p,vec2f(-6.3,5.4))+t*1.6+r*0.5);
      let fine=sin(dot(p,vec2f(9.7,23.0))-t*2.0+wave*0.9);
      s.normal=unit(s.normal+vec3f(r*0.055+fine*0.018,0.0,wave*0.05+fine*0.02));
      s.albedo*=0.94+0.065*wave+0.045*fine;
      s.roughness=0.12+0.03*wave;
      s.metallic=0.12;
    }
    case ${surfaceIds.wood}u: {
      let bend=noise(uv*vec2f(3.0,1.8));
      let grain=noise(vec2f(uv.x*52.0+bend*2.2,uv.y*4.0));
      s.albedo*=0.75+0.33*grain+0.1*bend;
      s.roughness+=0.1*(1.0-grain);
    }
    case ${surfaceIds.stone}u: {
      let mineral=noise(p*2.7);
      let grit=noise(p*23.6);
      s.albedo*=0.74+mineral*0.31+grit*0.15;
      s.roughness=max(s.roughness,0.86);
      s.normal=unit(s.normal+0.09*vec3f(grit-0.5,mineral-0.5,0.5-grit));
    }
    case ${surfaceIds.foliage}u: {
      let leaf=noise(p*6.8);
      let rim=saturate(-dot(s.normal,normalize(frame.sun.xyz)));
      s.albedo*=mix(vec3f(0.68,0.82,0.77),vec3f(1.16,1.08,0.94),leaf);
      s.emission+=s.albedo*frame.radiance.rgb*rim*0.09;
      s.roughness=0.86;
    }
    case ${surfaceIds.metal}u: {
      s.metallic=max(0.92,s.metallic);
      s.roughness=min(0.33,s.roughness)+0.06*noise(uv*vec2f(6,110));
    }
    case ${surfaceIds.tile}u: {
      let glaze=noise(uv*vec2f(9,3));
      let ridge=cos(uv.x*50.26548);
      s.albedo*=0.82+0.2*glaze+0.08*ridge;
      s.roughness=0.34-0.08*ridge;
    }
    case ${surfaceIds.custom}u: {
      ${custom}
    }
    default: {}
  }
  return s;
}
`;
}
