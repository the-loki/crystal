import type { ScreenInputs } from "@crystal/renderer";
import { flow } from "./noise.ts";
import { common } from "./shaders.ts";

export const lookup = /* wgsl */ `
@group(0) @binding(2) var field:texture_3d<f32>;
@group(0) @binding(3) var linear:sampler;

fn transfer(uv:vec2f,ray:Ray,end:f32)->vec4f {
  let z=sqrt(saturate((end-fog.limits.x)/(fog.limits.y-fog.limits.x)));
  return textureSampleLevel(field,linear,vec3f(uv,(z*fog.grid.x+0.5)/(fog.grid.x+1.)),0.);
}
`;

const media = /* wgsl */ `
struct Region {
  start:vec4f, extent:vec4f, rotation:vec4f,
  albedo:vec4f, emission:vec4f,
  frequency:vec4f, origin:vec4f,
}
@group(0) @binding(1) var destination:texture_storage_3d<rgba16float,write>;
@group(0) @binding(2) var<storage,read> regions:array<Region>;

fn signedDistance(p:vec3f,r:Region)->f32 {
  let kind=r.start.w;
  let v=p-r.start.xyz;
  if(kind==0.){return -1.;}
  if(kind==1.){return length(v)-r.extent.x;}
  if(kind==2.){
    let q=r.rotation;
    let t=2.*cross(q.xyz,v);
    let d=abs(v-q.w*t+cross(q.xyz,t))-r.extent.xyz;
    return length(max(d,vec3f(0)))+min(0.,max(d.x,max(d.y,d.z)));
  }
  let axis=r.extent.xyz;
  let f=saturate(dot(v,axis)/max(dot(axis,axis),1e-16));
  return length(v-axis*f)-r.extent.w;
}

struct Medium {tau:f32, scatter:vec3f, emission:vec3f}
fn sampleMedia(ray:Ray,p:vec3f,a:f32,b:f32,footprint:vec3f)->Medium {
  let h=extinction(ray,a,b);
  var m=Medium(h,vec3f(h),vec3f(0.));
  for(var i=0u;i<u32(fog.grid.y);i++){
    let r=regions[i];
    let d=signedDistance(p,r);
    if(d>r.emission.w){continue;}
    let weight=1.-saturate(d/max(1e-12,r.emission.w));
    let ds=weight*(b-a)*fogDensity(p,footprint,r.frequency,r.origin.xyz);
    let tau=ds*r.albedo.w;
    m.tau+=tau;
    m.scatter+=tau*r.albedo.rgb;
    m.emission+=ds*r.emission.rgb;
  }
  return m;
}
`;

const shadowSource = /* wgsl */ `
fn visibility(p:vec3f)->f32{
  let q=fog.light*vec4f(p,1.);
  let border=max(max(abs(q.x),abs(q.y)),abs(2.*q.z-1.));
  if(border>=1.){return 1.;}
  let uv=q.xy*vec2f(0.5,-0.5)+0.5;
  let visibility=sunVisibility(uv,q.z+fog.sun.w);
  return mix(visibility,1.,smoothstep(0.92,1.,border));
}
`;

const lighting = /* wgsl */ `
fn lamps(tile:u32,count:u32,p:vec3f,dir:vec3f)->vec3f {
  var light=vec3f(0.);
  for(var i=0u;i<count;i++){
    let lamp=tileLamp(tile,i);
    let delta=lamp.centerRadius.xyz-p;
    let dd=dot(delta,delta);
    let rr=lamp.centerRadius.w*lamp.centerRadius.w;
    if(dd>=rr){continue;}
    let l=delta*inverseSqrt(max(dd,1e-14));
    let radial=lampFalloff(lamp,l,dd,rr,fog.grid.w);
    light+=lamp.powerInner.xyz*(radial*phase(dot(l,dir)));
  }
  return light*fog.grid.z;
}
`;

export function integrate({
  lights,
  shadow,
  sunFilter,
}: Pick<ScreenInputs, "lights" | "shadow" | "sunFilter">) {
  return (
    common +
    flow +
    media +
    (lights ? lights.wgsl + lighting : "") +
    (sunFilter?.wgsl ?? "") +
    (shadow ? shadow.wgsl + shadowSource : "") +
    /* wgsl */ `
@compute @workgroup_size(8,8) fn integrate(@builtin(global_invocation_id) id:vec3u){
  let size=textureDimensions(destination);
  if(any(id.xy>=size.xy)){return;}
  let uv=(vec2f(id.xy)+0.5)/vec2f(size.xy);
  let ray=rayAt(uv);
  let sun=daylight(ray);
  let x=rayAt(uv+vec2f(1./f32(size.x),0.));
  let y=rayAt(uv+vec2f(0.,1./f32(size.y)));
  let span=max(abs(x.origin-ray.origin),abs(y.origin-ray.origin));
  let spread=max(abs(x.direction-ray.direction),abs(y.direction-ray.direction));
  ${
    lights
      ? `let tile=tileOffset(vec2u(uv*fog.limits.zw));
  let count=tileCount(tile);`
      : ""
  }
  var a=fog.limits.x;
  var trans=1.;
  var sum=vec3f(0.);
  textureStore(destination,vec3u(id.xy,0u),vec4f(sum,trans));
  for(var i=1u;i<size.z;i++){
    let f=f32(i)/fog.grid.x;
    let b=mix(fog.limits.x,fog.limits.y,f*f);
    let p=ray.origin+ray.direction*((a+b)*0.5);
    let footprint=max(span+spread*b,abs(ray.direction)*(b-a));
    let m=sampleMedia(ray,p,a,b,footprint);
    if(trans>0.00001){
      let stepT=exp(-m.tau);
      // Emission also works when extinction is zero.
      let mean=select((1.-stepT)/max(m.tau,1e-8),1.-0.5*m.tau,m.tau<0.001);
      var light=fog.ambient.rgb+sun${shadow ? "*visibility(p)" : ""}${sunFilter ? "*saturate(sunTransmission(p))" : ""};
      ${lights ? "light+=lamps(tile,count,p,ray.direction);" : ""}
      sum+=trans*(light*(m.scatter*mean)+m.emission*mean);
      trans*=stepT;
    }
    textureStore(destination,vec3u(id.xy,i),vec4f(min(sum,vec3f(65504.)),trans));
    a=b;
  }
}
`
  );
}
