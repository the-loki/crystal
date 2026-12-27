import { medium } from "../atmosphere/medium.ts";
import { cloudy, skyBackground, upperSky } from "../clouds/panorama.ts";

const single = /* wgsl */ `
@group(0) @binding(6) var depth:texture_depth_2d;
fn surface(p:vec2i)->vec2f{
  return vec2f(textureLoad(depth,p,0),1.);
}
`;

const multisampled = /* wgsl */ `
@group(0) @binding(6) var depth:texture_depth_multisampled_2d;
fn surface(p:vec2i)->vec2f{
  let samples=vec4f(textureLoad(depth,p,0),textureLoad(depth,p,1),
                    textureLoad(depth,p,2),textureLoad(depth,p,3));
  let z=max(max(samples.x,samples.y),max(samples.z,samples.w));
  let coverage=dot(vec4f(samples>vec4f(0.)),vec4f(.25));
  return vec2f(z,coverage);
}
`;

const projection = (layer: boolean) => /* wgsl */ `
struct Projection {
  relative:mat4x4f,
  km:f32,
  exposure:f32,
  steps:f32,
}
@group(0) @binding(0) var<uniform> weather:Weather;
@group(0) @binding(1) var panorama:texture_2d<f32>;
@group(0) @binding(2) var clearSky:texture_2d<f32>;
@group(0) @binding(3) var linear:sampler;
@group(0) @binding(7) var<uniform> camera:Projection;
@group(0) @binding(8) var halfLayer:texture_2d<f32>;

@vertex fn triangle(@builtin(vertex_index) i:u32)->@builtin(position) vec4f{
  let p=vec2f(f32((i<<1u)&2u),f32(i&2u))*2.-1.;
  return vec4f(p,0.,1.);
}

fn integrate(p:vec2i,z:f32)->vec4f{
  // Reversed depth zero already contains the completed panorama.
  if(z==0.){return vec4f(0.);}
  let uv=(vec2f(p)+.5)/vec2f(textureDimensions(depth));
  let h=camera.relative*vec4f(uv*vec2f(2.,-2.)+vec2f(-1.,1.),z,1.);
  let limit=length(h.xyz)*camera.km/abs(h.w);
  let d=normalize(h.xyz);
  let span=segment(d.y);
  let low=weather.layer.z>0.&&span.x<span.y;
  var high=0.;
  if(weather.profile.w>0.){
    high=cirrusDistance(d,max(9.8,weather.layer.x+weather.layer.y+2.));
  }
  if((!low||span.x>=limit)&&(high<=0.||high>=limit)){return vec4f(0.);}
  let coord=skyUV(d);
  let air=background(coord,d.y);
  var column=textureSampleLevel(panorama,linear,coord,0.);
  ${layer ? "column-=vec4f(incomingGlow(coord,d.y)*column.a,0.);" : ""}
  var value=column;
  if(limit<max(select(0.,span.y,low),high)){
    let clipped=layered(d,air,.5,min(limit,weather.profile.y),u32(camera.steps));
    // Converge to the background when geometry hides no extra cloud opacity.
    let matched=1.-smoothstep(.002,.11,max(0.,clipped.a-column.a));
    let coverage=saturate((1.-clipped.a)/max(.001,1.-column.a));
    var reuse=matched*coverage;
    if(low&&high<=limit&&span.y*dot(d.xz,d.xz)< -earth*d.y){
      // The first 2% above the nominal base is empty. Fade into the filtered
      // column only after crossing the bank, never over a nearby cockpit.
      let height=(cloudPosition(d,limit).y-weather.layer.x)/weather.layer.y;
      let portion=(limit-span.x)/max(.001,span.y-span.x);
      reuse=max(reuse,smoothstep(.6,.9,portion)*(1.-smoothstep(.02,.15,height)));
    }
    value=mix(clipped,column,reuse);
  }
  if(value.a>=1.){return vec4f(0.);}
  let light=(value.rgb-air*value.a)*camera.exposure;
  return vec4f(clamp(light,vec3f(0.),vec3f(65504.)),1.-value.a);
}

@fragment fn direct(@builtin(position) pos:vec4f)->@location(0) vec4f{
  let p=vec2i(pos.xy);
  let hit=surface(p);
  return integrate(p,hit.x)*hit.y;
}

@fragment fn traceHalf(@builtin(position) pos:vec4f)->@location(0) vec4f{
  let p=vec2i(pos.xy)*2;
  return integrate(p,surface(p).x);
}

@fragment fn reconstruct(@builtin(position) pos:vec4f)->@location(0) vec4f{
  let p=vec2i(pos.xy);
  let hit=surface(p);
  if(hit.x==0.){return vec4f(0.);}
  let lo=p/2;
  let hi=vec2i(textureDimensions(halfLayer))-1;
  var weight=0.;
  var sum=vec4f(0.);
  for(var i=0;i<4;i++){
    let q=min(lo+vec2i(i&1,i>>1),hi);
    let offset=abs(vec2f(p-q*2))*.5;
    let z=surface(q*2).x;
    let ratio=abs(z-hit.x)/max(z,hit.x);
    let w=(1.-offset.x)*(1.-offset.y)*(1.-smoothstep(.003,.035,ratio));
    sum+=w*textureLoad(halfLayer,q,0);
    weight+=w;
  }
  if(weight>0.){return sum*(hit.y/weight);}
  // No representative ray on this surface, e.g. a one-pixel wing.
  return integrate(p,hit.x)*hit.y;
}
`;

export function aerialShader(samples: number, layer = false) {
  return (
    medium +
    (samples === 1 ? single : multisampled) +
    cloudy +
    skyBackground +
    (layer ? upperSky(9) : "") +
    projection(layer)
  );
}
