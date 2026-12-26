import { kind } from "./sheet.ts";

const exhaust = /* wgsl */ `
  let y=uv.y;
  let streak=vec2f(uv.x*3.2+seed*7.,y*(7.+boost*9.)-time*7.4);
  let swirl=worldNoise(streak);
  let micro=worldNoise(streak*2.9+swirl*.43);
  let phase=6.283185*(y*(3.8+2.6*boost)-y*y*1.54)-.19*sin(time*12.+seed);
  let compression=.5+.5*cos(phase+.56*swirl);
  let rm=uv.x+(swirl-.5)*(.078+.64*y*y);
  let span=(.56+.135*compression)*exp(-1.4*y);
  let r=abs(rm)/(span+.19*y);
  let near=1.-smoothstep(.02,.69,y);
  let tongue=(.33+.54*boost)*near;
  let shock=pow(compression,2.8)*tongue;
  let core=exp(-r*r*(3.1+4.6*shock));
  let mantle=exp(-r*r*1.72);
  let burn=(.65+.38*micro)*smoothstep(.0,.04,y);
  let haze=(1.-smoothstep(.52,1.,y))*(.43+.98*swirl)*(.5+.5*micro);
  let heat=mix(vec3f(.266,.352,1.),vec3f(.149,.685,1.),near);
  s.emission=heat*(1.36+1.29*boost)*(.72+core)*(near+.39*burn);
  s.emission+=vec3f(1.,.814,.613)*core*(.45*near+shock*4.14);
  let gas=mantle*burn*(near*.43+shock*.29);
  let film=.042*exp(-4.1*rm*rm)*haze*smoothstep(0.,.13,y);
  alpha=(film+gas)*(1.-smoothstep(.76,.994,abs(uv.x)));
`;
const suspensions = /* wgsl */ `
  if(dot(uv,uv)>1.){discard;}
  let spray=part==${kind.spray}u;
  let age=f.color.a;
  let flow=uv*vec2f(2.85,2.31)+vec2f(23.*seed+age*1.11,age*-.91);
  let eddy=worldNoise(flow);
  let cap=worldNoise(flow*2.2+eddy*.65);
  let detail=1.-smoothstep(.009,.052,max(uvWidth.x,uvWidth.y));
  let mist=mix(.5,worldNoise(flow*6.25+cap*.87),detail);
  let rough=.34*eddy+.36*cap+.3*mist;
  let rim=dot(uv,uv)+(rough-.5)*.43;
  let density=(1.-smoothstep(.09,.92,rim))*smoothstep(.19,.76,rough);
  let lit=vec3f(.34,.236,.143)+vec3f(.41,.326,.225)*cap;
  let ice=vec3f(.676,.788,.823)+vec3f(.215)*mist;
  s.albedo=mix(lit,ice,select(0.,1.,spray));
  s.normal=unit(vec3f(eddy-.5,1.,cap-.5)+.32*view);
  s.emission=s.albedo*frame.radiance.rgb*(.034+.185*back)+s.albedo*frame.ambient.rgb*.24;
  s.metallic=0.;
  s.occlusion=.9;
  alpha=select(.72,.51,spray)*density;
`;

export const wakeSurfaceWGSL = /* wgsl */ `
if(materialVariant()==2050u){
  let part=u32(round(f.color.b));
  let seed=f.color.g;
  let boost=f.color.a;
  let view=unit(frame.eye.xyz-f.world);
  let back=pow(saturate(dot(-view,unit(frame.sun.xyz))),4.);
  var alpha=0.;
  s.normal=view;
  s.albedo=vec3f(0.);
  s.emission=vec3f(0.);
  s.metallic=1.;
  s.occlusion=0.;
  s.roughness=.95;
  switch part{
    case ${kind.flame}u:{
      ${exhaust}
    }
    case ${kind.halo}u:{
      let r=dot(uv,uv);
      let core=exp(-r*11.);
      s.emission=vec3f(.114,.57,1.)*(1.76+boost*1.18)+vec3f(.586,.88,1.)*core;
      alpha=.24*(1.-smoothstep(.01,.94,r))*exp(-r*4.5);
    }
    case ${kind.vapor}u:{
      let y=uv.y;
      let breaks=worldNoise(vec2f(y*7.-time*3.1,seed*9.));
      let axis=uv.x+(breaks-.5)*(.04+1.36*y);
      let striation=worldNoise(vec2f(uv.x*5.,y*14.-time*5.));
      let whorl=worldNoise(vec2f(y*34.-time*5.44,seed*7.32));
      let width=.41+.75*y;
      let side=exp(-axis*axis*3.7/(width*width));
      let fiber=exp(-abs(axis)*3.93);
      s.emission=vec3f(.824,.921,.992)*(.18+.235*back)*frame.radiance.rgb+frame.ambient.rgb;
      alpha=(.29*side+.183*fiber)*(.31+.73*striation)*(.52+.57*breaks)*(.53+.77*whorl)*exp(-2.18*y);
    }
    case ${kind.dust}u,${kind.spray}u:{
      ${suspensions}
    }
    case ${kind.ripple}u:{
      let age=f.color.a;
      let ripple=worldNoise(f.world.xz*.63-time*.22);
      let frost=worldNoise(f.world.xz*2.83+vec2f(.32,-.78)*time);
      let froth=smoothstep(.18,.82,.46*ripple+.54*frost);
      let coarse=worldNoise(f.world.xz*.262-time*.18);
      let jitter=.197*(coarse-.5)+.087*(ripple-.5);
      if(seed<.5){
        let wash=vec2f(abs(uv.x),uv.y);
        let fan=length(wash-vec2f(.366,-.027));
        let jet=length(wash-vec2f(.178,-.399));
        let pressure=min(fan,.109+jet)+jitter*.63;
        let comb=.5+.5*cos(39.*pressure-time*6.+3.*frost);
        let lobe=.51+.49*cos(31.*fan-time*5.7+2.7*ripple);
        let wall=smoothstep(.042,.245,pressure)*(1.-smoothstep(.285,.641,pressure));
        let fade=1.-smoothstep(.68,.979,length(uv));
        alpha=wall*(.116+.241*comb+.186*lobe)*(.214+.933*froth)*fade;
      }else{
        let strand=abs(uv.x)+jitter;
        let crest=1.-smoothstep(.016,.31,abs(strand-.587));
        let track=1.-smoothstep(.23,.85,strand);
        let falloff=1.-smoothstep(.09,1.,abs(uv.y));
        let dist=fract(strand*4.+coarse+.1*time);
        let race=smoothstep(.19,.48,dist)*(1.-smoothstep(.53,.86,dist));
        alpha=(crest*(.177+.32*race)+track*.117)*falloff*(1.-.43*age)*froth;
      }
      s.emission=vec3f(.74,.89,.934)*(frame.radiance.rgb*.19+frame.ambient.rgb*.84);
    }
    case ${kind.rotor}u:{
      let r=abs(uv.x);
      let parcel=vec2f(r*2.72-time*1.31+3.37*seed,uv.y*1.38+.75*r);
      let warm=worldNoise(parcel);
      let grain=worldNoise(parcel*4.61+warm);
      let turbulence=worldNoise(parcel*11.75+grain*1.64);
      let lift=uv.y+.47-.652*r+.45*(warm-.5);
      let skirt=smoothstep(.04,.26,r)*(1.-smoothstep(.42,1.,r));
      let near=exp(-abs(lift)*4.9)+.39*exp(-6.4*lift*lift);
      let cloud=warm*.46+grain*.31+turbulence*.23;
      alpha=skirt*near*smoothstep(.18,.69,cloud)*.97;
      s.emission=vec3f(.903,.571,.319)*(.146+.143*back)*frame.radiance.rgb;
      s.emission+=vec3f(.36,.21,.145)*frame.ambient.rgb;
    }
    case ${kind.scan}u:{
      let arc=.5+.5*sin(uv.y*25.13274-5.*seed);
      let line=exp(-44.*uv.x*uv.x);
      let envelope=exp(-4.*uv.x*uv.x);
      s.emission=vec3f(.16,1.,.94)*(1.2+boost*.68)+.43*line;
      alpha=(.51*line+.14*envelope)*(.23+.77*arc);
    }
    default:{}
  }
  s.opacity=alpha*f.color.r;
  if(s.opacity<.002){discard;}
  return s;
}
`;
