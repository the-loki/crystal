import { corona } from "./corona.ts";
import { medium } from "./medium.ts";
import { diffuseLookup, transport } from "./transport.ts";

export function scattering(mode: "single" | "dust" | "multiple") {
  const diffuse = mode === "multiple";
  const stratified = mode !== "single";
  return (
    medium +
    transport(stratified) +
    /* wgsl */ `
@group(0) @binding(1) var airMap:texture_storage_2d<rgba16float,write>;
${diffuse ? diffuseLookup : ""}

fn scatter(d:vec3f,source:vec4f,tint:vec3f,ground:vec3f,radius:f32)->vec3f {
  if((source.w==0.||source.y< -.32)&&all(ground==vec3f(0.))){return vec3f(0);}
  let h=weather.tint.w;
  let b=(earth+h)*d.y;
  let mu=clamp(dot(d,source.xyz),-1.,1.);
  let ray=rayleigh*(.75*(1.+mu*mu));
  let phase=cloudPhase(mu,weather.air.w);
  let aerosol=.003996*phase;
  var distance=atmosphereEnd(h,b);
  if(weather.profile.x>0. && d.y<tangent(h)){
    distance=groundEnd(h,b);
  }
  let closest=saturate(-b/max(.00001,distance));
  var path=Path(0.);
  var integral=vec3f(0.);
  for(var i=0;i<24;i++){
    let u=(f32(i)+.5)/24.;
    let w=stratify(u,closest);
    let t=${stratified ? "distance*w.x" : "distance*u*u"};
    let y=heightAt(h,b,t);
    let step=profile(y)*(${stratified ? "distance*w.y/24." : "distance*(2./24.)*u"});
    let along=(earth+h)*source.y+t*mu;
    let toLight=incoming(y,along,${diffuse ? "radius*earth*weather.optics.x" : "0."});
    let transmission=exp(-opticalDepth(path+step*.5));
    integral+=transmission*toLight*(ray*step.x+aerosol*step.y${stratified ? "+dustScatter*phase*step.w" : ""});
    ${diffuse ? "integral+=transmission*scatteringDepth(step)*irradiance(y,along)*(4.*skyPi*weather.optics.x);" : ""}
    path+=step;
  }
  return source.w*tint*integral/(4.*skyPi)+ground*exp(-opticalDepth(path));
}

@compute @workgroup_size(8,8)
fn build(@builtin(global_invocation_id) id:vec3u){
  let size=textureDimensions(airMap);
  if(any(id.xy>=size)){return;}
  let uv=(vec2f(id.xy)+.5)/vec2f(size);
  let curved=weather.profile.x>0.;
  let h=weather.tint.w;
  let y=select((1.-uv.y)*(1.-uv.y),elevation(uv.y,h),curved);
  let d=angularDirection(uv.x,y);
  let edge=select(0.,tangent(h),curved);
  var ground=vec3f(0.);
  if(curved && y<edge){
    let beam=weather.beam.rgb*max(0.,weather.sun.y)+weather.lunar.rgb*max(0.,weather.moon.y);
    ground=weather.ground.rgb*(beam/skyPi+weather.ambient.rgb);
  }
  let visible=1.-weather.solar.w;
  let sun=scatter(d,weather.sun,weather.tint.rgb*visible,ground,weather.beam.w);
  let moon=scatter(d,weather.moon,moonColor,vec3f(0.),weather.lunar.w);
  let fill=weather.twilight.rgb*(.48+.65*exp(-3.9*abs(y-edge)));
  let twilight=weather.ground.w*vec3f(.002,.004,.011)+fill;
  let rim=(y-edge-.008)/.047;
  let daylight=smoothstep(.0,.64,max(weather.solar.r,weather.solar.b));
  let dusk=daylight*(vec3f(.20,.057,.016)*exp(-rim*rim)+vec3f(.006,.016,.044)*exp(-1.38*abs(y-edge)))*smoothstep(.87,1.,weather.solar.w);
  textureStore(airMap,id.xy,vec4f(sun+moon+twilight+dusk,1.));
}
`
  );
}

export const skyShader =
  medium +
  /* wgsl */ `
@group(0) @binding(2) var<uniform> skyWeather:Weather;
@group(0) @binding(3) var skyPanorama:texture_2d<f32>;
@group(0) @binding(4) var skySampler:sampler;

fn skyHash(p:vec3f)->f32{
  let q=fract(p*vec3f(.1031,.11369,.13787));
  let v=q+dot(q,q.yzx+19.193);
  return fract((v.x+v.y)*v.z);
}

fn stars(dir:vec3f,footprint:f32,frequency:f32)->vec3f{
  let v=dir*frequency;
  let cell=floor(v);
  let key=skyHash(cell);
  let center=vec3f(skyHash(cell+2.),skyHash(cell+6.),skyHash(cell+9.))*.62+.19;
  let delta=length(fract(v)-center);
  let size=max(.047,frequency*footprint*.74);
  let fade=.047*.047/(size*size);
  let power=smoothstep(.93,1.,key)*exp(-2.*delta*delta/(size*size))*fade;
  return mix(vec3f(.56,.79,1.),vec3f(1.,.78,.47),skyHash(cell+14.))*power;
}

fn lunarNoise(p:vec2f)->f32{
  let c=vec3f(floor(p),9.);
  let f=smoothstep(vec2f(0.),vec2f(1.),fract(p));
  let a=mix(skyHash(c),skyHash(c+vec3f(1,0,0)),f.x);
  let b=mix(skyHash(c+vec3f(0,1,0)),skyHash(c+vec3f(1,1,0)),f.x);
  return mix(a,b,f.y);
}

fn moonSurface(d:vec3f,a:Weather)->f32{
  let offset=(d-a.moon.xyz)/a.lunar.w;
  let v=select(vec3f(0,1,0),vec3f(0,0,1),abs(a.moon.y)>.95);
  let east=normalize(cross(v,a.moon.xyz));
  let north=cross(east,a.moon.xyz);
  let uv=vec2f(dot(offset,east),dot(offset,north));
  let elevation=sqrt(max(0.,1.-dot(uv,uv)));
  let normal=normalize(offset-a.moon.xyz*elevation);
  let terrain=lunarNoise(uv*3.5)+.48*lunarNoise(uv*9.3)+.24*lunarNoise(uv*21.);
  let albedo=.42+.63*smoothstep(.58,1.09,terrain);
  return albedo*(.09+2.85*smoothstep(-.03,.13,dot(normal,a.sun.xyz)))*(.43+.57*elevation);
}

${corona}
fn skyRadiance(d:vec3f)->vec3f{
  let a=skyWeather;
  let sky=textureSampleLevel(skyPanorama,skySampler,skyUV(d),0.);
  let pixel=max(length(dpdx(d)),length(dpdy(d)));
  let halfPixel=max(pixel*.6,.00012);
  let disk=1.-smoothstep(a.beam.w-halfPixel,a.beam.w+halfPixel,length(d-a.sun.xyz));
  let moon=1.-smoothstep(a.lunar.w-halfPixel,a.lunar.w+halfPixel,length(d-a.moon.xyz));
  let glare=exp(-length(d-a.sun.xyz)/.017);
  var bodies=(18.*disk+.46*glare)*a.beam.rgb;
  var air=sky.rgb;
  if(a.solar.w>0.){
    bodies=corona(d,a,disk,moon,halfPixel);
    air*=1.-moon*sky.a*smoothstep(.82,1.,a.solar.w)*.94;
  }
  if(a.moon.w>0.){
    let halo=.37*exp(-length(d-a.moon.xyz)/(1.65*a.lunar.w));
    bodies+=halo*a.lunar.rgb;
    if(moon>0.){bodies+=moon*moonSurface(d,a)*a.lunar.rgb;}
  }
  if(a.ambient.w>0.){
    let field=stars(d,pixel,78.)+stars(d,pixel,157.)*.55;
    bodies+=12.*a.ambient.w*field*smoothstep(.025,.28,d.y);
  }
  if(a.optics.x>0.){
    let edge=select(0.,tangent(a.tint.w),a.profile.x>0.);
    bodies*=mix(1.,smoothstep(edge-halfPixel,edge+halfPixel,d.y),a.optics.x);
  }
  return air+sky.a*bodies;
}
`;
