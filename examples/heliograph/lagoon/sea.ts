const swell = /* wgsl */ `
  let span=abs(worldDx.xz)+abs(worldDy.xz);
  let pixel=max(span.x,span.y);
  let w=f.world.xz;
  let wind=mat2x2f(.8,.6,-.6,.8)*w;
  let gust=worldNoise(wind*.038+vec2f(-.45,.21)*time);
  let breakUp=worldNoise(wind*.119+vec2f(.43,-.14)*time);
  let crest=worldNoise(w*vec2f(.41,.83)+vec2f(.77,.31)*time);
  let scud=mat2x2f(.278,-.96,.96,.278)*w;
  let ringlet=scud*vec2f(.62,1.73)+vec2f(.33,1.25)*time+vec2f(breakUp,crest);
  let foamPhase=worldNoise(ringlet);
  let ripple=2.*foamPhase-1.;
  let micro=1.-smoothstep(.05,.46,pixel);
  let foamNoise=worldNoise(wind*vec2f(1.7,3.6)-1.67*time);
  let strength=f.material.y;
  let exposure=smoothstep(0.,.16,strength);
  var swellHeight=0.;
  var seaFoam=0.;
  var surfaceWidth=0.;
  var slope=vec2f(0.);
  if(exposure<1.){
    let comb=w+vec2f(14.*gust+4.4*breakUp,8.*breakUp+gust*4.);
    let kx=vec4f(.3,-.62,1.24,-2.16);
    let kz=vec4f(.18,.91,.46,3.5);
    let phase=comb.x*kx+comb.y*kz-time*vec4f(1.855,3.286,3.602,6.351)+crest*1.4;
    let footprint=abs(kx)*span.x+abs(kz)*span.y;
    let wave=cos(phase)*vec4f(.008,.009,.011,.009)*(1.-smoothstep(vec4f(.46),vec4f(1.88),footprint));
    slope=vec2f(dot(wave,vec4f(.86,-.56,.94,-.52)),dot(wave,vec4f(.51,.82,.35,.85)));
    let chop=wind*vec2f(.19,.58)+vec2f(-.21,.59)*time+vec2f(gust,breakUp);
    let mid=worldNoise(chop);
    let longWave=worldNoise(.12*wind.yx-.21*time);
    let shortWave=worldNoise(scud*vec2f(.21,.57)+.48*time);
    slope+=.078*(1.-smoothstep(.55,2.8,pixel))*(vec2f(mid,longWave)-.5);
    slope+=.085*(1.-smoothstep(.23,1.2,pixel))*(vec2f(crest,shortWave)-.5);
    slope+=micro*vec2f(ripple*.029,(foamNoise-.5)*.073);
    slope*=.59+.74*gust;
  }
  if(strength>0.){
    let breeze=vec2f(.95578,.294086)*strength;
    let waves=waterWaves(w,worldDx.xz,worldDy.xz,time,breeze);
    let surf=waterBreakers(w,worldDx.xz,worldDy.xz,time,breeze,f.color.a*80.-8.,f.uv,waves);
    slope=mix(slope,-waves.xy-surf.xy,exposure);
    swellHeight=(waves.z+surf.z)*exposure;
    seaFoam=surf.w;
    surfaceWidth=waves.w;
  }
`;

const wake = /* wgsl */ `
  let bearing=6.2831853*(f.material.x-.5);
  let along=vec2f(cos(bearing),sin(bearing));
  let d=w-(f.color.xy-.5)*131072.;
  let local=vec2f(dot(d,along.yx*vec2f(-1.,1.)), -dot(d,along));
  let width=max(0.,local.y)*.34+4.9;
  let arc=abs(local.x)-width;
  let trail=f.color.b*(1.-smoothstep(8.,107.,local.y))*smoothstep(-8.,1.,local.y);
  let spray=trail*(1.-smoothstep(0.,3.+max(0.,local.y)*.043,abs(arc)));
  let track=trail*(1.-smoothstep(.1,1.,abs(local.x)/width));
  let froth=saturate(.48+1.45*(foamNoise-.5)+.46*ripple);
  let swash=spray*(.73+.27*cos(arc*4.5-ripple*2.))+.64*track*froth;
  slope+=swash*(along.yx*vec2f(-1.,1.)*clamp(local.x,-1.,1.)*.112+vec2f(ripple*.31,crest*.45-.18));
`;

const contact = /* wgsl */ `
  let station=w-vec2f(4500.,2800.);
  let radius=length(station);
  var wash=0.;
  var shadow=0.;
  var signal=0.;
  if (radius < 850.) {
    let buoy=clamp(round((station.y-92.)/71.),0.,10.);
    let gap=vec2f(abs(station.x-12.5*sin(.48*buoy))-48.-.53*buoy*buoy,station.y-92.-71.*buoy);
    let marker=length(gap)-3.;
    let pier=length(station+vec2f(145.,58.))-40.;
    let plant=station-vec2f(246.,-145.);
    let curb=abs(plant)-vec2f(102.,49.);
    let dock=min(radius-41.,min(pier,max(curb.x,curb.y)));
    let wheels=vec2f(abs(plant.x+3.)-41.,plant.y-66.);
    let aerator=length(wheels*vec2f(.67,1.));
    let edge=max(0.,min(marker,dock));
    let pulse=sin(edge*3.1-4.6*time+1.8*crest);
    let frothLine=1.-smoothstep(.12,.93,abs(edge-.46+.28*ripple));
    let eddy=1.-smoothstep(.94,6.8,edge);
    let jet=1.-smoothstep(2.,11.,aerator+1.8*ripple);
    let suds=smoothstep(.19,.89,foamNoise+.46*ripple);
    wash=saturate((frothLine*.66+.16*eddy*(1.+pulse)+jet*1.1)*suds);
    shadow=1.-smoothstep(.02,3.,edge);
    slope+=(.067*eddy+.24*jet)*vec2f(foamNoise-.5,ripple);
    let tick=fract(time*.38);
    let reach=abs(radius-44.-tick*116.+gust*2.);
    signal=f.material.z*(1.-tick)*(1.-smoothstep(.2,5.,reach))*(.29+.52*crest);
  }
`;

const optics = /* wgsl */ `
  s.normal=unit(vec3f(slope.x,1.,slope.y));
  let view=unit(frame.eye.xyz-f.world);
  let ray=refract(-view,s.normal,.75188);
  let depth=max(.12,f.color.a*80.-8.+swellHeight);
  let path=min(depth/max(.16,-ray.y),37.);
  let bed=w+ray.xz*path;
  let channel=worldNoise(bed*.0018)*.78+.22*worldNoise(bed*.008)+.12*worldNoise(bed*.027);
  let stones=worldNoise(bed*.65);
  let light=sin(bed.x*1.26+bed.y*.62+sin(time*1.42+bed.y*.82))+sin(bed.y*1.8-time+bed.x*.49);
  let caustic=pow(max(0.,1.-abs(light)),6.)*(1.-smoothstep(.36,1.,pixel));
  let chalk=mix(vec3f(.56,.68,.54),vec3f(.88,.82,.63),channel)*(.79+.24*stones+.31*caustic);
  let transmission=exp(-path*vec3f(.56,.215,.18));
  let basin=mix(vec3f(.005,.075,.102),vec3f(.022,.31,.318),saturate(channel*.44+.83-.043*depth));
  let sprayLine=1.-smoothstep(.16,.82,abs(depth+.13*light+.37*ripple));
  let bubbles=1.+micro*(1.48*(foamNoise-.5)+.38*ripple);
  let foam=saturate(wash+swash*(.56+1.08*stones)+mix(sprayLine*(.26+.84*stones),seaFoam*bubbles,exposure));
  s.albedo=mix(mix(basin,chalk,transmission),vec3f(.87,.96,.915),foam);
  s.occlusion=1.-.38*shadow;
  s.albedo*=1.-.26*shadow;
  s.metallic=.036;
  s.roughness=mix(.128+.068*gust+.27*foam+.048*(1.-micro),surfaceWidth+.27*foam,exposure);
  s.coat=.24;
  s.coatRoughness=mix(.13,.91*surfaceWidth,exposure)+.17*foam;
  s.emission=signal*vec3f(.047,.71,.65);
`;

export const sea = swell + wake + contact + optics;
