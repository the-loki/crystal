import { bridge } from "./road.ts";

export const roadEdge = /* wgsl */ `
 if(variant==2u){
   let d=uv.x;
   let x=uv.y;
   let along=max(uvWidth.x*.56,.001);
   let across=max(uvWidth.y*.56,.001);
   let edge=max(along,across);
   let sand=mix(noise(vec2f(d*7.12,x*10.4)),.5,smoothstep(.024,.086,edge));
   let chips=(noise(vec2f(d*36.,x*45.))-.5)*(1.-smoothstep(.007,.034,edge));
   let dist=abs(fract(d*.5+.5)-.5)*2.;
   let joint=(1.-smoothstep(.006,.023+along,dist+chips*.018))*min(1.,.022/along);
   let stripe=-sin(1.570796*d)+.037*chips;
   let red=mix(smoothstep(-along*1.58,along*1.58,stripe),.5,smoothstep(.51,1.65,along));
   let span=d>=${bridge[0]}.&&d<=${bridge[1]}.;
   let color=select(vec3f(.81,.054,.016),vec3f(.026,.279,.391),span);
   let kerb=mix(vec3f(.89,.86,.75),color,red);
   let weather=.62+.26*sand+.14*chips+.22*noise(vec2f(d*1.38,x*3.85));
   let fade=smoothstep(7.51,7.647,x)+smoothstep(.12,.65,along)*.21;
   let exposed=smoothstep(.54,.79,sand*.67+chips*.55);
   let cement=vec3f(.46,.434,.401);
   let coating=mix(kerb,cement,saturate(fade+.63*exposed));
   s.albedo*=coating*weather*(1.-.44*joint);
   s.roughness=clamp(.55+.12*sand+.13*fade+.096*joint,.4,.93);
   if(x>7.63&&x<7.91){
     let pit=abs(fract((d-2.86)/12.+.5)-.5)*12.;
     let gutter=abs(x-7.766);
     let tray=(1.-smoothstep(.48-along,.48+along,pit))*(1.-smoothstep(.112-across,.112+across,gutter));
     let bar=.5+.5*sin(d*78.54);
     let slots=smoothstep(.32,.54,bar)*(1.-smoothstep(.43,.45,pit))*(1.-smoothstep(.078,.085,gutter));
     let fill=mix(slots,.43,smoothstep(.008,.036,edge));
     let grate=mix(vec3f(.143,.161,.168),vec3f(.004,.006,.007),fill);
     s.albedo=mix(s.albedo*.61,grate,tray);
     s.roughness=mix(s.roughness,.35+.17*fill,tray);
     s.metallic=.69*tray;
     s.occlusion*=1.-.71*tray*fill;
   }
   return s;
 }
 if(variant==3u){
   let footprint=max(uvWidth.x,uvWidth.y);
   let brush=noise(uv*vec2f(4.,184.));
   let scratch=mix(brush,.5,smoothstep(.004,.018,uvWidth.y));
   let salt=noise(uv*vec2f(.51,6.6));
   let overlap=abs(fract(uv.x*.25+.5)-.5)*4.;
   let fade=1.-smoothstep(.035,.24,footprint);
   let splice=(1.-smoothstep(.008,.02+uvWidth.x,abs(overlap-.155)))*fade;
   let bolt=length(vec2f(overlap-.083,abs(uv.y-.587)-.093));
   let cap=(1.-smoothstep(.009,.018+uvWidth.y,bolt))*fade;
   s.albedo*=vec3f(.56,.635,.738)*(.68+.38*salt+.15*scratch)*(1.-.63*splice-.56*cap);
   s.roughness=.31+.14*scratch+.16*splice;
   return s;
 }
`;
