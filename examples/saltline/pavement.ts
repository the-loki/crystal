import { bridge, laneWidth } from "./road.ts";

// Track position and lateral offset of rubber left on corner entry.
const braking = [
  [12, 48, -0.11, 0.33, 0.57],
  [75, 144, 0.46, 3.37, 0.72],
  [218, 302, 2.36, -2.31, 0.81],
  [391, 466, -2.6, -3.55, 0.43],
  [855, 935, 0.47, 3.18, 0.65],
  [1037, 1103, 2.55, -0.98, 0.83],
  [1149, 1190, -2.32, -3.48, 0.46],
  [1372, 1450, -3.44, 0.53, 0.72],
  [1514, 1584, 3.01, 2.72, 0.61],
  [1672, 1716, 1.77, -0.26, 0.45],
];

const runs = braking
  .map(
    ([from, to, left, right, strength]) => `
  if(d>${from}.&&d<${to}.){
    let t=(d-${from}.)/${to - from}.;
    slide=mix(${left},${right},t*(1.5-.5*t));
    brake=${strength}*smoothstep(.0,.24,t)*(1.-smoothstep(.58,1.,t));
  }
`,
  )
  .join("");

export const wheelWear = /* wgsl */ `
   let laneIndex=round(lane/${laneWidth});
   let sway=noise(vec2f(.046*d,laneIndex*2.59))-.5;
   let track=abs(lane-laneIndex*${laneWidth}+.29*sway);
   let tire=abs(track-.826)+.045*(grain-.53);
   let depth=1.-smoothstep(.078,.41+aa,tire);
   let streak=mix(noise(vec2f(lane*15.73,d*.28)),.5,smoothstep(.015,.052,aa));
   let polish=depth*(.56+.29*weather+.24*streak);
   var slide=0.;
   var brake=0.;
   ${runs}
   var skid=0.;
   if(brake>0.){
     let offset=abs(lane-slide-.067*sway)-.827;
     let edge=abs(offset)+.039*(grain-.45);
     let width=aa+.07*blur;
     let contact=1.-smoothstep(.074-width,.164+width,edge);
     let stripe=cos(109.*offset)*.12*(1.-smoothstep(.006,.024,width));
     skid=brake*contact*(.61+.18*weather+.21*grain+stripe);
   }
   let rubber=saturate(.45*polish+.73*skid);
   s.albedo*=1.-rubber;
   s.roughness=clamp(s.roughness*.94+.024+gravel*.14-.19*polish-.071*skid,.33,.92);
`;

// A continuous top course over eight spans. Fade the teeth and tooling before they alias.
export const bridgeDeck = /* wgsl */ `
   if(d>${bridge[0] - 0.22}&&d<${bridge[1] + 0.22}){
     let span=(d-${bridge[0]}.)/44.;
     let joint=abs(fract(span+.5)-.5)*44.;
     let score=sin(74.*lane+weather*.4)*(1.-smoothstep(.006,.025,aa));
     let strip=1.-smoothstep(.046-aa,.046+aa,abs(x-4.37));
     s.albedo*=1.+.054*score-.21*strip*min(1.,.04/aa);
     s.roughness=clamp(s.roughness+.03*score-.041,.31,.82);
     s.normal=unit(s.normal+.015*score*vec3f(.847,0.,.531));
     if(joint<.24+blur){
       let slots=1.-smoothstep(.05,.24,blur);
       let inset=(1.-smoothstep(.208-blur,.208+blur,joint))*min(1.,.21/blur);
       let teeth=sin(lane*45.)*.022*(1.-smoothstep(.014,.04,aa));
       let groove=abs(joint-.122+teeth);
       let plate=(1.-smoothstep(.063-blur,.064+blur,groove))*min(1.,.064/blur);
       let rivet=length(vec2f(abs(fract(lane*2.5)-.5)*.4,groove));
       let bolts=(1.-smoothstep(.009,.021,rivet))*(1.-smoothstep(.004,.015,max(aa,blur)));
       let steel=plate*(1.-bolts*.72)*slots;
       s.albedo=mix(s.albedo,vec3f(.009,.011,.013),inset*.92);
       s.albedo=mix(s.albedo,vec3f(.135,.16,.178)*(.76+.36*grain),steel);
       s.metallic=mix(s.metallic,.76,steel);
       s.roughness=mix(s.roughness,.328,steel);
       s.occlusion*=1.-.42*inset*(1.-steel);
     }
   }
`;

export const repairs = /* wgsl */ `
   if(d<${bridge[0] - 0.25}||d>${bridge[1] + 0.25}){
     let zone=floor((d+8.)/26.);
     let lateral=hash(vec2f(zone,0.));
     let size=hash(vec2f(18.,zone));
     let across=lane-(4.16-8.32*lateral);
     let along=d-(5.3+zone*26.+sin(zone*5.39)*6.8);
     let cut=abs(vec2f(across+.09*along*(size-.5),along))-vec2f(.58+.74*size,1.24+2.33*size);
     let side=cut.x>cut.y;
     let fade=select(blur,aa,side);
     let nick=(grains-.5)*.096+(dust-.5)*.036*close;
     let edgeDist=max(cut.x,cut.y)+nick;
     let repaired=1.-smoothstep(.51,.69,hash(vec2f(zone,zone*9.1)));
     let infill=repaired*(1.-smoothstep(-fade-.014,fade+.014,edgeDist));
     let tar=repaired*(1.-smoothstep(.014,.039+fade,abs(edgeDist)));
     let workRate=.79+.16*cos(zone*1.75)+.05*weather;
     let roller=sin(across*196.+.53*grains)*(1.-smoothstep(.003,.015,aa));
     s.albedo=mix(s.albedo,s.albedo*vec3f(.54,.574,.61)*(1.+.073*roller),infill*workRate);
     s.roughness=mix(s.roughness,.409+gravel*.083,infill*workRate);
     let paving=abs(x-${laneWidth}+(weather-.5)*.096+nick*.32);
     let lineSeal=1.-smoothstep(.008,.029+aa,paving);
     let old=abs(lane+2.1*sin(zone*3.33+1.)+.07*along+.31*(grains-.5)+nick);
     let fault=(1.-smoothstep(.008,.032+aa,old))*(1.-smoothstep(.2,5.,abs(along)));
     let seal=saturate(tar*min(1.,.048/fade)+(.67*lineSeal+fault)*(1.-infill)*min(1.,.024/aa));
     s.albedo*=1.-seal*.64;
     s.roughness=mix(s.roughness,.391,seal);
     s.occlusion*=1.-.19*seal;
   }
`;

// Wind-driven spray collects below the sea-facing curb, away from the racing line.
export const runoff = /* wgsl */ `
   if(lane< -3.75&&(d<${bridge[0]}.||d>${bridge[1]}.)){
     let bay=smoothstep(832.,876.,d)*(1.-smoothstep(1084.,1120.,d));
     let pier=smoothstep(43.,72.,d)*(1.-smoothstep(161.,207.,d));
     let cape=smoothstep(1418.,1467.,d)*(1.-smoothstep(1762.,1801.,d));
     let tide=bay+.84*pier+.91*cape;
     let wash=noise(vec2f(lane*.33,d*.47));
     let spray=noise(vec2f(lane*1.51+wash*.82,d*.33));
     let ripples=noise(vec2f(lane*6.4,d*.96));
     let pools=.37*wash+.33*spray+.12*weather+.12*ripples+.06*grain;
     let dry=.43*(1.-smoothstep(3.75,6.38,x));
     let water=smoothstep(3.75,4.85,x)*tide*smoothstep(.292+dry,.435+dry,pools);
     s.albedo*=1.-water*.43;
     s.roughness=mix(s.roughness,.186+.052*grain,water);
     s.normal=unit(mix(s.normal,unit(f.normal),water*.68));
     s.coat=.38*water;
     s.coatRoughness=.147;
   }
`;

// At speed the distant aggregate shrinks beneath a pixel. Carry the lost
// normal variance into the specular lobe, leaving wet shoulders intact.
export const microfacetWidth = /* wgsl */ `
   let grazing=1.-smoothstep(.105,.532,abs(dot(unit(frame.eye.xyz-f.world),f.normal)));
   let lost=grazing*(.704+.296*smoothstep(.008,.091,footprint));
   let variance=.239*lost*(1.-saturate(s.coat*3.));
   s.roughness=min(.933,sqrt(s.roughness*s.roughness+variance));
`;
