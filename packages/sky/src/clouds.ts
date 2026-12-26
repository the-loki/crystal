import { medium } from "./air.ts";
import { cirrus } from "./cirrus.ts";
import { storm } from "./storm.ts";
import { opticalCoefficients } from "./transport.ts";

export const cloudy = /* wgsl */ `
@group(0) @binding(4) var volumes:texture_3d<f32>;
@group(0) @binding(5) var repeatNoise:sampler;

override enhancedClouds:u32=1u;
fn cloudQuality()->f32{
  if(enhancedClouds==0u){return 0.;}
  return max(weather.optics.x,weather.optics.w);
}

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
  var end=min(exit.y,weather.profile.y);
  if(entry.x>start){end=min(end,entry.x);}
  if(ground.x>=0.){end=min(end,ground.x);}
  return vec2f(start,end);
}

fn cloudPosition(direction:vec3f,t:f32)->vec3f{
  var p=weather.origin.xyz+direction*t;
  p.y+=dot(direction.xz,direction.xz)*t*t/(2.*earth);
  return p;
}

${storm}
fn cloudDensity(p:vec3f,footprint:f32)->f32{
  let h=(p.y-weather.layer.x)/weather.layer.y;
  if(h<=0.||h>=1.){return 0.;}
  let lift=weather.profile.z;
  let horizontal=mix(.106,.079,lift);
  let shear=mix(.034,.018,lift)*h;
  let origin=vec3f(horizontal*p.x+shear,h*mix(.19,.17,lift),horizontal*p.z)/weather.origin.w;
  var q=origin;
  let strength=select(0.,weather.optics.w,enhancedClouds!=0u);
  if(strength>0.){q-=anvilWind(h,strength);}
  let weatherMap=textureSampleLevel(volumes,repeatNoise,vec3f(q.x*.42,.31,q.z*.42),0.);
  let coverage=weather.layer.z*1.06-.53+(weatherMap.r-.5)*.78;
  let large=textureSampleLevel(volumes,repeatNoise,q+weatherMap.agr*.105,0.);
  let base=.02+mix(.16,.125,lift)*large.a;
  let tower=smoothstep(.26,.78,.66*large.r+.34*weatherMap.r);
  let top=mix(.43+.4*large.r+.2*weatherMap.g,.34+.62*tower,lift);
  let shoulder=mix(.31,top*.65,lift);
  var shape=smoothstep(base,base+mix(.1,.056,lift),h)*(1.-smoothstep(shoulder,top,h));
  var density=.61*large.r+.35*large.g+.24*large.b+coverage*.46-.64-.32*(1.-shape);
  // Weather controls the spacing of banks. Cellular lobes are more pronounced
  // on the sunlit cap and the erosion field tears apart the base.
  let body=.52*large.r+.26*large.g+.22*large.b;
  let formation=body+coverage*.47-.54-.38*(1.-shape)+.059*tower;
  density=mix(density,formation,lift);
  if(strength>0.){
    let cell=thunderhead(h,coverage,weatherMap,large);
    shape=mix(shape,cell.x,strength);
    density=mix(density,cell.y,strength);
  }
  let feather=mix(1.,smoothstep(-.27,-.1,density),lift);
  if(density<-.17-.1*lift||shape<=0.){return 0.;}
  if(footprint<.24){
    var detail=origin;
    if(cloudQuality()>0.) {
      let excess=max(0.,horizontal*weather.layer.y-.18);
      detail.y+=(h-.38)*excess*.81*cloudQuality()/weather.origin.w;
    }
    let edge=textureSampleLevel(volumes,repeatNoise,detail*mix(2.27,3.16,lift)+large.bga*.18,0.);
    let wisps=textureSampleLevel(volumes,repeatNoise,detail*mix(6.91,9.35,lift)+edge.abr*.07,0.);
    let shapeDetail=.21*(edge.g-.5)+.18*(edge.b-.5)+.115*(edge.a-.5);
    let fine=.105*(wisps.g-.5)+.083*(wisps.b-.5);
    density+=feather*shapeDetail*(1.+.58*lift)*(1.-smoothstep(.04,.24,footprint));
    density+=feather*fine*(1.+1.06*lift)*(1.-smoothstep(.009,mix(.102,.17,lift),footprint));
    if(lift>0. && footprint<.12 && abs(density)<.19){
      let flecks=textureSampleLevel(volumes,repeatNoise,detail*21.57+wisps.agr*.072,0.);
      let fineEdge=.123*(flecks.g-.46)+.099*(flecks.b-.46)+.073*(flecks.a-.5);
      density+=lift*feather*(1.-smoothstep(.08,.19,abs(density)))*fineEdge*(1.-smoothstep(.026,.12,footprint));
    }
  }
  let width=mix(1.,.63,lift);
  return smoothstep(-.028*width-.115*footprint,.081*width+.19*footprint,density)*shape*weather.layer.w;
}

fn sunlight(p:vec3f)->f32{
  let d=weather.key.xyz;
  let s=weather.layer.y;
  let width=saturate(s/weather.origin.w*.42)*cloudQuality();
  var tau=cloudDensity(p+d*s*.032,.052+.072*width)*.07;
  tau+=cloudDensity(p+d*s*.13,.12+.105*width)*.17;
  tau+=cloudDensity(p+d*s*.34,.25+.26*width)*.28;
  tau+=cloudDensity(p+d*s*.69,.25+.57*width)*.53;
  tau+=cloudDensity(p+d*s*1.35,.25+.96*width)*.86;
  return s*tau;
}

fn cloudEmission(p:vec3f)->vec3f{
  if(weather.emitter.w==0.){return vec3f(0.);}
  let v=(p-weather.origin.xyz-weather.emitter.xyz)*weather.emitter.w;
  let r2=dot(v,v);
  let edge=max(0.,1.-r2);
  return weather.emission.rgb*(edge*edge/(1.+7.3*r2));
}

fn radiance(d:vec3f,p:vec3f,density:f32)->vec3f{
  let h=clamp((p.y-weather.layer.x)/weather.layer.y,0.,1.);
  let mu=dot(d,weather.key.xyz);
  let phase=.72*cloudPhase(mu,.73)+.28*cloudPhase(mu,-.31);
  let tau=sunlight(p);
  let direct=exp(-tau);
  let fill=.45*exp(-tau*.34)+.11*exp(-tau*.09);
  let light=weather.cloudLight.rgb*(direct*phase+fill)*.094;
  let bounce=weather.ambient.rgb*vec3f(.73,.84,1.)*(.33+.69*h);
  let strength=select(0.,weather.optics.w,enhancedClouds!=0u);
  let lift=max(weather.profile.z,strength);
  let emission=cloudEmission(p);
  if(lift==0.){return light+bounce+emission;}
  let powder=1.-exp(-density*.28);
  let angle=smoothstep(-.5,.93,mu);
  let shadow=.53*exp(-tau*.375)+.14*exp(-tau*.104);
  let diffusion=mix(.43+.57*powder,1.,angle);
  let core=phase*direct*.92+shadow*(.36+1.55*h);
  let silver=cloudPhase(mu,.88)*.17*exp(-tau*.72);
  let beam=weather.cloudLight.rgb*min(3.8,.096*core*diffusion+.072*silver);
  let ground=weather.ground.rgb*.014*weather.cloudLight.rgb*(1.-h);
  let multiple=weather.ambient.rgb*vec3f(.78,.91,1.09)*(.19+.93*h)+ground;
  var result=beam+multiple;
  if(strength>0.){
    let cell=stormLight(h,tau,phase,mu,diffusion,powder);
    result=mix(result,cell,strength);
  }
  return mix(light+bounce,result,lift)+emission;
}

${opticalCoefficients}
// A nearby cloud obscures the tangent and all air behind the hit.
// Use the midpoint density and local source term on the visible segment.
fn cloudPerspective(d:vec3f,p:vec3f,t:f32,surface:vec3f)->vec3f{
  let h=max(0.,.5*(weather.origin.y+p.y));
  let molecular=weather.air.x*rayleigh*exp(-h/8.);
  let mist=.00444*weather.air.y*exp(-h/1.2);
  let sand=weather.optics.y*exp(-h/weather.optics.z)/weather.optics.z;
  let extinction=molecular+mist+sand*dust;
  let aerosol=.9*mist+sand*dustScatter;
  let mu=dot(d,weather.key.xyz);
  let phase=.75*(1.+mu*mu);
  let forward=min(8.,cloudPhase(mu,weather.air.w));
  let observer=select(weather.beam.rgb,weather.lunar.rgb,weather.key.w>0.);
  let direct=mix(observer,weather.cloudLight.rgb,.5)/(4.*skyPi);
  let scatter=(molecular*phase+aerosol*forward)*direct;
  let fill=(molecular+aerosol)*weather.ambient.rgb*.5;
  let source=(scatter+fill)/max(extinction,vec3f(.000001));
  return mix(source,surface,exp(-extinction*t));
}

fn march(d:vec3f,bg:vec3f,seed:f32,limit:f32,steps:u32)->vec4f{
  let range=segment(d.y);
  let stop=min(range.y,limit);
  if(weather.layer.z==0.||stop<=range.x){return vec4f(bg,1.);}
  let len=range.y-range.x;
  let curvature=smoothstep(2.,14.,len)*.88;
  // Near or inside the layer, anchor the depth samples to the camera.
  // Scaling every sample by the exit distance produces stripes at grazing angles.
  let near=max(.045,.47*weather.origin.w);
  let spread=log2(1.+weather.profile.y/near);
  let span=near*3.8;
  let shape=1.-inverseSqrt(1.+weather.profile.y/span);
  let height=weather.origin.y-weather.layer.x;
  let inside=smoothstep(-.75,0.,min(height,weather.layer.y-height));
  let advanced=cloudQuality();
  let shifted=inside*smoothstep(0.,.1,weather.profile.z);
  let aligned=max(advanced,shifted);
  let centerWeight=select(smoothstep(0.,.16,advanced),1.,advanced==0.||shifted>0.);
  // Only rays close to the disc need to suppress the amplified residual
  // transmission. Other directions stop at the usual diffuse tolerance.
  let glare=smoothstep(.978,.991,dot(d,weather.key.xyz));
  let cutoff=.002*exp2(-7.*advanced*glare);
  var transmission=1.;
  var light=vec3f(0.);
  var start=range.x;
  for(var i=0u;i<steps;i++){
    let u=(f32(i)+1.)/f32(steps);
    if(start>=stop){break;}
    let ordinary=range.x+len*mix(u,u*u,curvature);
    let extended=range.x+near*(exp2(u*spread)-1.);
    let reciprocal=1./max(.0001,1.-u*shape);
    let shell=span*(reciprocal*reciprocal-1.);
    let end=min(stop,mix(mix(ordinary,extended,shifted),shell,advanced));
    if(end<=start){continue;}
    let step=end-start;
    let t=start+mix(seed,.5,aligned*.85)*step;
    start=end;
    var p=cloudPosition(d,t);
    let footprint=step/weather.origin.w;
    var density:f32;
    var weights=vec3f(0.);
    var densities=vec3f(0.);
    var separation=vec3f(0.);
    if(aligned>0. && footprint>.095) {
      let resolved=.018+t*.005+footprint*.052;
      let edge=.035*smoothstep(.24,1.74,t)*(1.-smoothstep(5.,13.,t));
      var filterWidth=min(.32,resolved+advanced*edge);
      var offset=d*(step/3.);
      if(centerWeight<1.){
        filterWidth=mix(min(.32,footprint*.62),filterWidth,centerWeight);
        offset=d*mix(step*.25,step/3.,centerWeight);
      }
      let front=cloudDensity(p-offset,filterWidth);
      let back=cloudDensity(p+offset,filterWidth);
      let center=cloudDensity(p,filterWidth);
      var sum=front+center+back;
      density=sum/3.;
      if(centerWeight<1.){
        sum=front+center*centerWeight+back;
        density=sum/(2.+centerWeight);
      }
      if(sum<.0001){continue;}
      var centroid=(back-front)/max(sum,.0001);
      if(advanced>0.){
        // Prefer the front irradiated surface when the interval is opaque.
        let absorbed=1.-exp(-vec3f(front,center*centerWeight,back)*(step/(2.+centerWeight)));
        let visible=absorbed*vec3f(1.,1.-absorbed.x,(1.-absorbed.x)*(1.-absorbed.y));
        let normalized=visible/max(dot(visible,vec3f(1.)),.0001);
        let middle=normalized.z-normalized.x;
        centroid=mix(centroid*centerWeight,middle,advanced);
        // A single lighting point can jump between disconnected towers
        // kilometres apart. Resolve their irradiance independently.
        let split=smoothstep(.74,1.31,footprint)*advanced;
        if(split>0.){
          weights=normalized;
          centroid-=middle*split;
          separation=offset*split;
          densities=mix(vec3f(density),vec3f(front,center,back),split);
        }
      }
      p+=offset*centroid;
    }else if(footprint>.048){
      let filterWidth=min(.32,footprint*.62);
      let offset=d*(step*.25);
      density=.5*(cloudDensity(p-offset,filterWidth)+cloudDensity(p+offset,filterWidth));
    }else{
      density=cloudDensity(p,footprint);
    }
    if(density<.0001){continue;}
    let extent=weather.profile.y;
    let opacity=1.-exp(-step*density*(1.-smoothstep(extent*13./23.,extent,t)));
    let air=mix(.054,.025,weather.profile.z);
    let haze=exp(-t*air)*(1.-smoothstep(extent*8./23.,extent*22./23.,t));
    var surface=vec3f(0.);
    if(all(weights==vec3f(0.))){
      surface=radiance(d,p,density);
    }else{
      for(var k=0u;k<3u;k++){
        if(weights[k]<.0001){continue;}
        let at=p+separation*(f32(k)-1.);
        surface+=weights[k]*radiance(d,at,densities[k]);
      }
    }
    var color=mix(bg,surface,haze);
    if(advanced>0.){
      let nearColor=cloudPerspective(d,p,t,surface);
      let fade=smoothstep(extent*.62,extent*.96,t);
      color=mix(color,mix(nearColor,bg,fade),advanced);
    }
    light+=transmission*opacity*color;
    transmission*=1.-opacity;
    if(transmission<cutoff){break;}
  }
  return vec4f(light+transmission*bg,transmission);
}
${cirrus}
`;

export const skyBackground = /* wgsl */ `
fn background(uv:vec2f,y:f32)->vec3f{
  if(weather.profile.x>0.){
    return textureSampleLevel(clearSky,linear,vec2f(uv.x,atmosphereV(y,weather.tint.w)),0.).rgb;
  }
  let air=textureSampleLevel(clearSky,linear,vec2f(uv.x,1.-sqrt(max(y,0.))),0.).rgb;
  let beam=weather.beam.rgb*max(0.,weather.sun.y)+weather.lunar.rgb*max(0.,weather.moon.y);
  let ground=weather.ground.rgb*(beam/skyPi+weather.ambient.rgb);
  return mix(air,ground,smoothstep(0.,.095,-y));
}

`;

export function upperSky(binding: number) {
  return /* wgsl */ `
 @group(0) @binding(${binding}) var skyLayer:texture_2d<f32>;
 fn incomingGlow(uv:vec2f,y:f32)->vec3f{
  if(weather.emission.w==0.||y<=0.){return vec3f(0.);}
  let texel=textureSampleLevel(skyLayer,linear,uv*vec2f(1.,2.),0.).rgb;
  return texel*(weather.emission.w*smoothstep(.002,.124,y));
 }
 `;
}

export function panorama(clouds: boolean, layer = false) {
  return (
    medium +
    /* wgsl */ `
@group(0) @binding(0) var<uniform> weather:Weather;
@group(0) @binding(1) var output:texture_storage_2d<rgba16float,write>;
@group(0) @binding(2) var clearSky:texture_2d<f32>;
@group(0) @binding(3) var linear:sampler;
${clouds ? cloudy : ""}
${skyBackground}
${layer ? upperSky(clouds ? 6 : 4) : ""}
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
  var value=${clouds ? "layered(d,bg,.37+.26*seed,weather.profile.y,u32(weather.cloudLight.w))" : "vec4f(bg,1.)"};
  ${layer ? "value+=vec4f(incomingGlow(uv,d.y)*value.a,0.);" : ""}
  textureStore(output,id.xy,clamp(value,vec4f(0.),vec4f(65504.)));
}
`
  );
}
