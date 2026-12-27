import { propWash } from "./patrol.ts";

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
  let waterDepth=f.color.a*80.-8.;
  let windMix=smoothstep(0.,.16,strength);
  var swellHeight=0.;
  var seaFoam=0.;
  var surfaceWidth=0.;
  var slope=vec2f(0.);
  if(windMix<1.){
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
    // Broad shifts in wind direction break up coherent crests across the
    // whole lake without injecting per-frame noise into the reflection.
    let eddy=worldNoise(wind*vec2f(.005,.008)-time*vec2f(.018,.007));
    let zone=worldNoise(scud*.017-time*.047);
    let breeze=vec2f(.95578,.294086)*strength*(.67+.55*eddy+.15*zone);
    let packet=w+vec2f(eddy+zone*.26,zone+eddy*.4)*12.;
    let waves=waterWaves(packet,worldDx.xz,worldDy.xz,time,breeze);
    let drift=worldNoise(w*.23+vec2f(.074,-.048)*time);
    let shelfOffset=smoothstep(.037,.56,length(f.uv))*(drift-.5)*1.06;
    let tide=waterDepth+.51*waves.z+.16*(drift-.5);
    let surf=waterBreakers(w,worldDx.xz,worldDy.xz,time,breeze,tide,f.uv,waves);
    slope=mix(slope,-waves.xy-surf.xy,windMix);
    swellHeight=(waves.z+surf.z+shelfOffset)*windMix;
    seaFoam=surf.w;
    surfaceWidth=waves.w+.041*smoothstep(.55,4.5,pixel);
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
    signal=f.parameter*(1.-tick)*(1.-smoothstep(.2,5.,reach))*(.29+.52*crest);
  }
`;

const optics = /* wgsl */ `
  s.normal=unit(vec3f(slope.x,1.,slope.y));
  let view=unit(frame.eye.xyz-f.world);
  let ray=refract(-view,s.normal,.75188);
  let depth=max(.12,waterDepth+swellHeight);
  var color=vec3f(0.);
  var foam=0.;
  if(windMix<1.){
    let path=min(depth/max(.16,-ray.y),37.);
    let bed=w+ray.xz*path;
    let channel=worldNoise(bed*.0018)*.78+.22*worldNoise(bed*.008)+.12*worldNoise(bed*.027);
    let stones=worldNoise(bed*.65);
    let light=sin(bed.x*1.26+bed.y*.62+sin(time*1.42+bed.y*.82))+sin(bed.y*1.8-time+bed.x*.49);
    let caustic=pow(max(0.,1.-abs(light)),6.)*(1.-smoothstep(.36,1.,pixel));
    let chalk=mix(vec3f(.56,.68,.54),vec3f(.88,.82,.63),channel)*(.79+.24*stones+.31*caustic);
    let transmission=exp(-path*vec3f(.56,.215,.18));
    let basin=mix(vec3f(.005,.058,.102),vec3f(.022,.31,.318),saturate(channel*.44+.83-.043*depth));
    let sprayLine=1.-smoothstep(.16,.82,abs(depth+.13*light+.37*ripple));
    foam=saturate(wash+swash*(.56+1.08*stones)+sprayLine*(.26+.84*stones));
    color=mix(basin,chalk,transmission);
  }
`;

const foam = /* wgsl */ `
    let eddy=margin*(1.-smoothstep(.04,2.1,wall))*(.06+.27*crest);
    let baseFoam=wash+eddy+swash*(.68+.92*crest)+seaFoam;
    var surf=baseFoam;
    if(baseFoam>.0001 && pixel<.46){
      let v=wind+vec2f(-.31,.092)*time;
      let holes=worldNoise(v*vec2f(4.6,7.3)+vec2f(ripple,crest));
      let mesh=worldNoise(scud*13.6+vec2f(1.3,-1.8)*time+vec2f(holes,ripple));
      let keep=1.-smoothstep(vec3f(.036,.012,.004),vec3f(.19,.071,.024),vec3f(pixel));
      var froth=1.+micro*(.99*(foamNoise-.5)+.42*ripple);
      froth+=1.32*(holes-.5)*keep.x+2.04*(mesh-.5)*keep.y;
      if(pixel<.024){
        let beads=worldNoise(v*43.8+vec2f(mesh,holes)*1.6);
        froth+=1.61*(beads-.5)*keep.z;
      }
      surf*=max(0.,froth);
    }
    foam=mix(foam,saturate(surf),windMix);
`;

const brine = /* wgsl */ `
  if(windMix>0.){
    // Intersect the refracted ray with the local bottom tangent.
    let path=min(depth/max(.32,-ray.y-dot(f.uv,ray.xz)),37.);
    let bed=w+ray.xz*path;
    let bar=worldNoise(w*.0027);
    let gulf=worldNoise(w*.0087+bar*.68);
    let terrace=worldNoise(w*.037+gulf);
    let shelf=1.-smoothstep(1.,17.,depth+9.4*(bar-.5)+4.4*(gulf-.5)+1.7*(terrace-.5));
    let water=mix(vec3f(.003,.026,.061),vec3f(.005,.207,.216),shelf);
    // The sediment plume follows the lower canyon and widens into the salt pan.
    let head=max(0.,w.x);
    let bank=w.y-4760.-.177*max(0.,w.x+760.)-.331*head;
    let braid=worldNoise(vec2f(w.x*.0024,bank*.009)+gulf*.84)-.5;
    let inlet=1.-smoothstep(.22,1.,abs(bank/(156.+.48*head)+braid*.68));
    let river=(1.-smoothstep(-1160.,1460.,w.x+340.*braid))*mix(1.,inlet,smoothstep(-1780.,-960.,w.x));
    let silt=mix(vec3f(.008,.094,.071),vec3f(.036,.185,.119),.61*gulf+.39*terrace);
    let steep=smoothstep(.094,.54,length(f.uv));
    let wall=depth/max(.06,length(f.uv));
    let margin=steep*(1.-smoothstep(.25,5.4,wall))*(.52+.48*breakUp);
    let body=mix(water,silt,river)*(.87+.22*gulf+.08*terrace)+margin*vec3f(.02,.122,.078);
    let extinction=mix(vec3f(.78,.302,.247),vec3f(1.16,.6,.75),river);
    let transmission=exp(-path*extinction)*(1.-smoothstep(12.,19.,path));
    var floorColor=vec3f(0.);
    if(path<19.){
      let bedrock=worldNoise(bed*.24+terrace);
      let sand=mix(.5,worldNoise(bed*1.93+bedrock),1.-smoothstep(.15,.78,pixel));
      let chalk=mix(vec3f(.239,.394,.307),vec3f(.67,.548,.352),.54*bar+.26*gulf+.2*bedrock);
      let rock=mix(vec3f(.069,.043,.024),vec3f(.348,.229,.134),.6*bedrock+.4*terrace);
      let stones=smoothstep(.08,.55,length(f.uv));
      var grains=.72+.42*bedrock+.19*sand;
      if(pixel<.22){
        grains+=(worldNoise(bed*9.65)-.5)*.26*(1.-smoothstep(.04,.22,pixel));
      }
      if(pixel<.57 && depth<9.){
        let warp=vec2f(worldNoise(bed*.52+time*.21),worldNoise(bed*.37-time*.16));
        let q=mat2x2f(.86,.51,-.51,.86)*bed+warp*1.47;
        let n1=worldNoise(q*1.36+time*vec2f(.16,-.11));
        let n2=worldNoise(q.yx*vec2f(-1.14,1.37)+time*vec2f(-.12,.17));
        let gap=abs(vec2f(n1,n2)-vec2f(.48,.54));
        let light=1.-smoothstep(.003,.069,min(gap.x,gap.y));
        let focus=smoothstep(.07,.85,depth)*(1.-smoothstep(3.5,9.,depth))*(1.-.43*strength-.43*river);
        grains+=.52*(light-.24)*focus*(1.-smoothstep(.045,.57,pixel));
      }
      floorColor=mix(chalk,rock,max(stones,.75*river))*grains;
    }
    color=mix(color,mix(body,floorColor,transmission),windMix);
    ${foam}
  }
`;

const response = /* wgsl */ `
  s.albedo=mix(color,vec3f(.87,.96,.915),foam);
  s.occlusion=1.-.38*shadow;
  s.albedo*=1.-.26*shadow;
  s.metallic=.036;
  s.roughness=mix(.128+.068*gust+.27*foam+.048*(1.-micro),surfaceWidth+.27*foam,windMix);
  s.coat=.24;
  s.coatRoughness=mix(.13,.91*surfaceWidth,windMix)+.17*foam;
  s.emission=signal*vec3f(.047,.71,.65);
`;

export const sea = swell + wake + contact + propWash + optics + brine + response;
