import { liveries } from "./field.ts";
import { bridge, courseLength, laneWidth } from "./road.ts";

const boxes = liveries
  .map(
    ({ grid: [d, lane] }) => `
  if(abs(d-${d}.)<2.88){
    slot=vec2f(abs(lane-(${lane})),d-${d}.);
  }`,
  )
  .join("");

export const roadPaint = /* wgsl */ `
  let footprint=max(aa,blur);
  let visible=1.-smoothstep(.005,.037,footprint);
  let speck=(noise(vec2f(lane*86.,d*47.))-.5)*visible;
  let chip=(dust-.5)*.022*close+speck*.039+(grain-.5)*.019;
  let halfStripe=.077+chip;
  let dash=abs(fract(d*.1)-.5)*10.;
  let dashed=mix(1.-smoothstep(1.95-blur,1.95+blur,dash+chip),.39,smoothstep(.95,3.1,blur));
  let stripe=abs(x-${laneWidth * 0.5});
  let inner=(1.-smoothstep(halfStripe-aa,halfStripe+aa,stripe))*min(1.,halfStripe/aa);
  let border=(1.-smoothstep(.099-aa,.099+aa,abs(x-6.706)-chip))*min(1.,.099/aa);
  let narrow=(1.-smoothstep(.038-aa,.038+aa,abs(x-6.921)-chip*.75))*min(1.,.038/aa);
  let start=(1.-smoothstep(.139-blur,.139+blur,abs(d-36.)-chip))*min(1.,.139/blur);
  var line=max(border,max(inner*dashed,start));
  var accent=narrow;
  if(d>-3.&&d<33.){
    var slot=vec2f(50.);
    ${boxes}
    let across=(1.-smoothstep(.059-blur,.059+blur,abs(slot.y-2.64)+chip))*min(1.,.06/blur);
    let sides=(1.-smoothstep(.052-aa,.052+aa,abs(slot.x-1.32)-chip))*min(1.,.052/aa);
    let tips=smoothstep(1.45-blur,1.45+blur,slot.y)*(1.-smoothstep(2.69-blur,2.69+blur,slot.y));
    let rear=1.-smoothstep(.359-blur,.359+blur,abs(slot.y+2.13));
    let gridMark=max(across*(1.-smoothstep(1.37-aa,1.37+aa,slot.x)),sides*tips);
    line=max(line,gridMark);
    accent=max(accent,rear*sides);
  }
  let chalk=clamp(.46+.35*grain+.14*weather+.31*speck,.29,.95);
  let flake=smoothstep(.51,.72,speck+.36*(1.-dust))*.84;
  let film=(1.-flake)*(.94-.42*skid-.11*polish);
  let trim=select(vec3f(1.,.53,.058),vec3f(.039,.6,.74),d>=${bridge[0]}.&&d<=${bridge[1]}.);
  let ink=mix(vec3f(.93,.901,.814),trim,accent)*chalk;
  let coverage=max(line,accent)*film;
  s.albedo=mix(s.albedo,ink,coverage);
  s.roughness=mix(s.roughness,.46+.16*grain,coverage);
  s.normal=unit(mix(s.normal,unit(f.normal),coverage*.35));
  if(abs(d-${courseLength}.)<1.12+blur){
    let finish=1.-smoothstep(1.05-blur,1.05+blur,abs(d-${courseLength}.));
    let blocks=sin(5.969*(lane+8.))*sin(5.969*(d-${courseLength}.));
    let square=smoothstep(-footprint*7.,footprint*7.,blocks);
    let white=mix(square,.5,smoothstep(.07,.235,footprint));
    s.albedo=mix(s.albedo,vec3f((.02+.91*white)*chalk),finish*(1.-flake));
  }
`;
