import type { Instance } from "@crystal/renderer";
import { Frame } from "../solar/frame.ts";
import { softPanel } from "./case.ts";
import type { Instruments, readout } from "./state.ts";
import { label } from "./vectors.ts";

export function center(mesh: ReturnType<Frame["finish"]>, platform: Frame) {
  platform.add(mesh, [0, -0.512, -1.078], [-0.217, 0, 0]);
}
export function primary() {
  const face = new Frame();
  face.add(softPanel(0.684, 0.218, [1, 1, 1]), [0, 0, 0.042]);
  const panel = new Frame();
  center(face.finish(), panel);
  return panel.finish();
}
export function indicate(
  item: Instance,
  { flight: f, darkness }: Instruments,
  nav: ReturnType<typeof readout>,
) {
  // One degree per notch, stored as two exact nine-bit integers. A zero
  // bearing code leaves the heading tape clean when no course is selected.
  const mark = nav.range > 0 ? 181 + Math.round((nav.course * 180) / Math.PI) : 0;
  item.tint = [
    (nav.heading * 512 + mark) / 262144,
    nav.speed / 2048,
    (Math.min(8191, nav.agl) * 2 + Number(nav.alert)) / 16384,
  ];
  item.roughness = 0.5 + f.pitch / 4;
  item.metallic = 0.5 + f.bank / 4;
  item.emissive = 1.34 - 0.741 * darkness;
}

export const primaryWGSL = /*wgsl*/ `
fn hrHorizon(p:vec2f,pitch:f32,bank:f32,px:f32)->vec3f {
 let c=cos(bank);let t=sin(bank);
 let level=vec2f(c*p.x+t*p.y,c*p.y-t*p.x+pitch*216.);
 let horizon=hrInk(abs(level.y)-1.12,px);
 let sky=smoothstep(-1.32,1.32,level.y);
 let earth=mix(vec3f(.154,.071,.036),vec3f(.025,.163,.214),sky);
 let angle=level.y/18.84956;
 let band=round(angle);
 let full=abs(fract(.5*band)-.5);
 let tick=hrBox(vec2f(level.x,level.y-band*18.84956),vec2f(15.+24.*full,.9),px);
 let ladder=tick*step(7.5,abs(level.x))*.58;
 let wing=abs(p.x);
 let guide=hrBox(vec2f(wing-49.,p.y),vec2f(26.,2.),px);
 let cue=hrLine(vec2f(wing,p.y),vec2f(0.,1.),vec2f(13.,-8.),2.,px);
 let glow=earth*(.42+.58*exp(-abs(level.y)*.019));
 return glow+hrIce*max(horizon,ladder)+hrHeat*(guide+cue);
}
fn hrCompass(p:vec2f,heading:f32,course:f32,px:f32)->vec3f{
 let x=p.x+heading*3.5;
 let angle=round(x/17.5);
 let long=abs(fract(angle*.5)-.5);
 let marks=hrBox(vec2f(x-angle*17.5,p.y+14.),vec2f(.88,4.+12.*long),px);
 let tag=hrDigits(p,12.1,3u,heading,true,px);
 let block=hrBox(p,vec2f(34.,17.),px);
 let xFix=clamp(3.5*course,-94.,94.);
 let cursor=hrInk(abs(p.x-xFix)+abs(p.y+18.)-5.85,px);
 let nav=select(vec3f(0.),hrHeat*cursor,course>=-180.);
 return nav+hrDark+hrIce*(marks*(1.-block)*.56+tag)+hrSea*hrBox(p-vec2f(0.,-17.),vec2f(28.,1.2),px);
}
fn hrPrimary(uv:vec2f,channels:vec3f,angles:vec2f,px:f32)->vec3f{
 let p=(uv-.5)*vec2f(684.,218.);
 let compass=round(channels.r*262144.);
 let heading=floor(compass/512.);
 let course=compass-512.*heading-181.;
 let speed=round(channels.g*2048.);
 let code=round(channels.b*16384.);
 let agl=floor(code*.5);
 let danger=code>2.*agl;
 if(abs(p.x)<111.){
  if(p.y>59.){return hrCompass(p-vec2f(0.,83.),heading,course,px);}
  return hrHorizon(p+vec2f(0.,18.),angles.x,angles.y,px);
 }
 let left=p.x<0.;
 let q=vec2f(abs(p.x),p.y);
 let ink=select(hrSea,hrHeat,danger&&!left);
 let x=select(227.,-227.,left);
 let speedTag=hrLabel(p-vec2f(x-71.,68.),${label("SPD")},2.84,px);
 let heightTag=hrLabel(p-vec2f(x-71.,68.),${label("AGL")},2.84,px);
 let unit=hrLabel(p-vec2f(x+13.,68.),select(${label(" M")},${label("KM/H")},left),2.51,px);
 let ticks=hrBox(vec2f(q.x-130.,fract(p.y*.04762+.5)*21.-10.5),vec2f(6.,1.05),px);
 let shelf=hrBox(q-vec2f(229.,-43.),vec2f(77.,1.1),px);
 let edge=hrBox(q-vec2f(114.,0.),vec2f(.91,96.),px);
 let value=select(agl,speed,left);
 let readout=hrDigits(p-vec2f(x+1.,8.),23.2,4u,value,true,px);
 let fraction=select(min(agl/150.,1.),speed/1116.,left);
 let level=(q.x-153.)/153.;
 let bar=hrBox(q-vec2f(229.,-69.),vec2f(76.,6.7),px);
 let lit=step(select(level,1.-level,left),fraction);
 let detail=ink*(select(heightTag,speedTag,left)+bar*step(.19,fract(level*19.))*(.118+lit*.618));
 let digits=select(hrIce,hrHeat,danger&&!left)*readout;
 return hrDark+digits+detail+hrIce*(shelf*.27+edge*.42+ticks*.57+unit*.75);
}
`;
