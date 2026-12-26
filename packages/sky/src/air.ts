import { corona } from "./corona.ts";

export const medium = /* wgsl */ `
struct Weather {
  sun: vec4f,
  moon: vec4f,
  air: vec4f,
  tint: vec4f,
  ground: vec4f,
  beam: vec4f,
  lunar: vec4f,
  ambient: vec4f,
  layer: vec4f,
  origin: vec4f,
  cloudLight: vec4f,
  key: vec4f,
  profile: vec4f,
  solar: vec4f,
}
const skyPi=3.141592654;
const earth=6360.;
const moonColor=vec3f(.45,.67,1.);

fn tangent(h:f32)->f32 {
  return -sqrt(h*(2.*earth+h))/(earth+h);
}

// Reserve the lower quarter of the LUT for rays hitting the ground. Pack
// samples quadratically on either side of the tangent to resolve the limb.
fn elevation(v:f32,h:f32)->f32 {
  let edge=tangent(h);
  let t=.75-v;
  return edge+t*t*select(-(1.+edge)*16.,(1.-edge)/.5625,t>=0.);
}

fn atmosphereV(y:f32,h:f32)->f32 {
  let edge=tangent(h);
  if(y>=edge){return .75-.75*sqrt((y-edge)/(1.-edge));}
  return .75+.25*sqrt((edge-y)/(1.+edge));
}

fn angularDirection(u:f32,y:f32)->vec3f {
  let angle=(u-.5)*(2.*skyPi);
  let horizontal=sqrt(max(0.,1.-y*y));
  return vec3f(cos(angle)*horizontal,y,sin(angle)*horizontal);
}

fn cloudPhase(mu:f32,g:f32)->f32 {
  let base=max(.001,1.+g*g-2.*g*mu);
  return (1.-g*g)/(base*sqrt(base));
}

fn skyUV(dir:vec3f)->vec2f {
  let angle=atan2(dir.z,select(dir.x,1.,dot(dir.xz,dir.xz)<1e-12));
  return vec2f(.5+angle/(2.*skyPi),.5-asin(clamp(dir.y,-1.,1.))/skyPi);
}
`;

export const scattering =
  medium +
  /* wgsl */ `
@group(0) @binding(0) var<uniform> weather: Weather;
@group(0) @binding(1) var airMap:texture_storage_2d<rgba16float,write>;

fn profile(h:f32)->vec3f {
  let k=weather.air.xyz;
  return k*vec3f(exp(-h/8.),exp(-h/1.2),max(0.,1.-abs(h-25.)/15.));
}

fn opticalDepth(path:vec3f)->vec3f {
  return vec3f(.005802,.013558,.0331)*path.x
    +.00444*path.y + vec3f(.00065,.001881,.000085)*path.z;
}

// Using height differences avoids subtracting large squared radii at grazing incidence.
fn heightAt(h:f32,b:f32,d:f32)->f32 {
  let delta=h*(2.*earth+h)+d*(2.*b+d);
  return max(0.,delta/(sqrt(earth*earth+delta)+earth));
}

fn atmosphereEnd(h:f32,b:f32)->f32{
  return sqrt(b*b+(100.-h)*(2.*earth+h+100.))-b;
}

fn incoming(h:f32,b:f32)->vec3f {
  if(b< -sqrt(h*(2.*earth+h))){return vec3f(0);}
  let distance=atmosphereEnd(h,b);
  var path=vec3f(0.);
  for(var i=0;i<10;i++){
    let at=(f32(i)+.5)/10.;
    path+=profile(heightAt(h,b,distance*at*at))*(.2*at*distance);
  }
  return exp(-opticalDepth(path));
}

fn scatter(d:vec3f,source:vec4f,tint:vec3f,ground:vec3f)->vec3f {
  if((source.w==0.||source.y< -.32)&&all(ground==vec3f(0.))){return vec3f(0);}
  let h=weather.tint.w;
  let b=(earth+h)*d.y;
  let mu=clamp(dot(d,source.xyz),-1.,1.);
  let ray=vec3f(.005802,.013558,.0331)*(.75*(1.+mu*mu));
  let aerosol=.003996*cloudPhase(mu,weather.air.w);
  var distance=atmosphereEnd(h,b);
  if(weather.profile.x>0. && d.y<tangent(h)){
    let delta=h*(2.*earth+h);
    distance=delta/max(.000001,-b+sqrt(max(0.,b*b-delta)));
  }
  var path=vec3f(0.);
  var integral=vec3f(0.);
  for(var i=0;i<24;i++){
    let u=(f32(i)+.5)/24.;
    let t=distance*u*u;
    let y=heightAt(h,b,t);
    let step=profile(y)*(distance*(2./24.)*u);
    let toLight=incoming(y,(earth+h)*source.y+t*mu);
    let transmission=exp(-opticalDepth(path+step*.5));
    integral+=transmission*toLight*(ray*step.x+aerosol*step.y);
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
  let sun=scatter(d,weather.sun,weather.tint.rgb*visible,ground);
  let moon=scatter(d,weather.moon,moonColor,vec3f(0.));
  let twilight=weather.ground.w*vec3f(.002,.004,.011);
  let rim=(y-edge-.008)/.047;
  let daylight=smoothstep(.0,.64,max(weather.solar.r,weather.solar.b));
  let dusk=daylight*(vec3f(.20,.057,.016)*exp(-rim*rim)+vec3f(.006,.016,.044)*exp(-1.38*abs(y-edge)))*smoothstep(.87,1.,weather.solar.w);
  textureStore(airMap,id.xy,vec4f(sun+moon+twilight+dusk,1.));
}
`;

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
  return air+sky.a*bodies;
}
`;
