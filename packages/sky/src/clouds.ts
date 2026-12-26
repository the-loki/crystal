import { medium } from "./air.ts";

const cloudy = /* wgsl */ `
@group(0) @binding(4) var volumes:texture_3d<f32>;
@group(0) @binding(5) var repeatNoise:sampler;

fn sphere(direction:f32,h:f32,targetHeight:f32)->vec2f{
  let b=(earth+h)*direction;
  let disc=b*b+(targetHeight-h)*(2.*earth+h+targetHeight);
  if(disc<0.){return vec2f(1e5,-1e5);}
  let root=sqrt(disc);
  return vec2f(-b-root,-b+root);
}

fn segment(direction:f32)->vec2f{
  let y=weather.origin.y;
  let bottom=weather.layer.x;
  let entry=sphere(direction,y,bottom);
  let exit=sphere(direction,y,bottom+weather.layer.y);
  let ground=sphere(direction,y,0.);
  var start=max(0.,exit.x);
  if(y<bottom){start=entry.y;}
  var end=min(exit.y,23.);
  if(entry.x>start){end=min(end,entry.x);}
  if(ground.x>=0.){end=min(end,ground.x);}
  return vec2f(start,end);
}

fn cloudPosition(direction:vec3f,t:f32)->vec3f{
  var p=weather.origin.xyz+direction*t;
  p.y+=dot(direction.xz,direction.xz)*t*t/(2.*earth);
  return p;
}

fn cloudDensity(p:vec3f,footprint:f32)->f32{
  let h=(p.y-weather.layer.x)/weather.layer.y;
  if(h<=0.||h>=1.){return 0.;}
  let q=vec3f(.106*p.x+.034*h,h*.19,.106*p.z)/weather.origin.w;
  let weatherMap=textureSampleLevel(volumes,repeatNoise,vec3f(q.x*.42,.31,q.z*.42),0.);
  let coverage=weather.layer.z*1.06-.53+(weatherMap.r-.5)*.78;
  let large=textureSampleLevel(volumes,repeatNoise,q+weatherMap.agr*.105,0.);
  let base=.02+.16*large.a;
  let cap=.43+.4*large.r+.2*weatherMap.g;
  let shape=smoothstep(base,base+.1,h)*(1.-smoothstep(.31,cap,h));
  var density=.61*large.r+.35*large.g+.24*large.b+coverage*.46-.64-.32*(1.-shape);
  if(density<-.17||shape<=0.){return 0.;}
  if(footprint<.24){
    let edge=textureSampleLevel(volumes,repeatNoise,q*2.27+large.bga*.18,0.);
    let wisps=textureSampleLevel(volumes,repeatNoise,q*6.91+edge.abr*.07,0.);
    let shapeDetail=.21*(edge.g-.5)+.18*(edge.b-.5)+.115*(edge.a-.5);
    let fine=.105*(wisps.g-.5)+.083*(wisps.b-.5);
    density+=shapeDetail*(1.-smoothstep(.04,.24,footprint));
    density+=fine*(1.-smoothstep(.009,.102,footprint));

  }
  return smoothstep(-.028-.115*footprint,.081+.19*footprint,density)*shape*weather.layer.w;
}

fn sunlight(p:vec3f)->f32{
  let d=weather.key.xyz;
  let s=weather.layer.y;
  var tau=cloudDensity(p+d*s*.032,.052)*.07;
  tau+=cloudDensity(p+d*s*.13,.12)*.17;
  tau+=cloudDensity(p+d*s*.34,.25)*.28;
  tau+=cloudDensity(p+d*s*.69,.25)*.53;
  tau+=cloudDensity(p+d*s*1.35,.25)*.86;
  return s*tau;
}

fn radiance(d:vec3f,p:vec3f)->vec3f{
  let h=clamp((p.y-weather.layer.x)/weather.layer.y,0.,1.);
  let mu=dot(d,weather.key.xyz);
  let phase=.72*cloudPhase(mu,.73)+.28*cloudPhase(mu,-.31);
  let tau=sunlight(p);
  let direct=exp(-tau);
  let fill=.45*exp(-tau*.34)+.11*exp(-tau*.09);
  let light=weather.cloudLight.rgb*(direct*phase+fill)*.094;
  let bounce=weather.ambient.rgb*vec3f(.73,.84,1.)*(.33+.69*h);
  return light+bounce;
}

fn march(d:vec3f,bg:vec3f,seed:f32)->vec4f{
  let range=segment(d.y);
  if(range.y<=range.x){return vec4f(bg,1.);}
  let steps=u32(weather.cloudLight.w);
  let len=range.y-range.x;
  let curvature=smoothstep(2.,14.,len)*.88;
  var transmission=1.;
  var light=vec3f(0.);
  var start=range.x;
  for(var i=0u;i<steps;i++){
    let u=(f32(i)+1.)/f32(steps);
    let end=range.x+len*mix(u,u*u,curvature);
    let step=end-start;
    let t=start+seed*step;
    start=end;
    let p=cloudPosition(d,t);
    let footprint=step/weather.origin.w;
    var density:f32;
    if(footprint>.048){
      let filterWidth=min(.32,footprint*.62);
      let offset=d*(step*.25);
      density=.5*(cloudDensity(p-offset,filterWidth)+cloudDensity(p+offset,filterWidth));
    }else{
      density=cloudDensity(p,footprint);
    }
    if(density<.0001){continue;}
    let opacity=1.-exp(-step*density*(1.-smoothstep(13.,23.,t)));
    let haze=exp(-t*.054)*(1.-smoothstep(8.,22.,t));
    light+=transmission*opacity*mix(bg,radiance(d,p),haze);
    transmission*=1.-opacity;
    if(transmission<.002){break;}
  }
  return vec4f(light+transmission*bg,transmission);
}
`;

export function panorama(clouds: boolean) {
  return (
    medium +
    /* wgsl */ `
@group(0) @binding(0) var<uniform> weather:Weather;
@group(0) @binding(1) var output:texture_storage_2d<rgba16float,write>;
@group(0) @binding(2) var clearSky:texture_2d<f32>;
@group(0) @binding(3) var linear:sampler;
${clouds ? cloudy : ""}
fn background(uv:vec2f,y:f32)->vec3f{
  let air=textureSampleLevel(clearSky,linear,vec2f(uv.x,1.-sqrt(max(y,0.))),0.).rgb;
  let beam=weather.beam.rgb*max(0.,weather.sun.y)+weather.lunar.rgb*max(0.,weather.moon.y);
  let ground=weather.ground.rgb*(beam/skyPi+weather.ambient.rgb);
  return mix(air,ground,smoothstep(0.,.095,-y));
}

@compute @workgroup_size(8,8)
fn build(@builtin(global_invocation_id) id:vec3u){
  let size=textureDimensions(output);
  if(any(id.xy>=size)){return;}
  let uv=(vec2f(id.xy)+.5)/vec2f(size);
  let d=angularDirection(uv.x,sin((.5-uv.y)*skyPi));
  let bg=background(uv,d.y);
  let f=fract(vec3f(id.xyx)*vec3f(.1031,.1030,.0973));
  let v=f+dot(f,f.yzx+33.33);
  let seed=fract((v.x+v.y)*v.z);
  let value=${clouds ? "march(d,bg,.37+.26*seed)" : "vec4f(bg,1.)"};
  textureStore(output,id.xy,clamp(value,vec4f(0.),vec4f(65504.)));
}
`
  );
}
