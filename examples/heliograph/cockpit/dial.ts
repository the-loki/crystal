import { type MeshData, surface } from "@crystal/geometry";
import type { Instance } from "@crystal/renderer";
import { Frame } from "../solar/frame.ts";
import type { Instruments, readout } from "./state.ts";
import { label } from "./vectors.ts";

export function flank(frame: Frame, mesh: MeshData, side: number) {
  frame.add(mesh, [side * 0.557, -0.493, -1.013], [-0.124, -side * 0.185, 0]);
}

export function dial(side: number) {
  const face = surface(12, 12, (u, v) => {
    const x = 2 * u - 1,
      y = 2 * v - 1;
    return [0.094 * x * Math.sqrt(1 - 0.5 * y * y), 0.094 * y * Math.sqrt(1 - 0.5 * x * x), 0.049];
  });
  const verts = face.vertices;
  for (let i = 0; i < verts.length; i += 12) {
    verts[i + 6] = 0.5 + verts[i] / 0.188;
    verts[i + 7] = 0.5 + verts[i + 1] / 0.188;
  }
  const f = new Frame();
  flank(f, face, side);
  return f.finish();
}
export function propulsion(m: Instance, { flight: f, darkness }: Instruments) {
  m.tint = [f.throttle, f.boost, f.hover];
  m.roughness = f.gear;
  m.metallic = 0.5 + f.climb / 512;
  m.emissive = 1.17 - 0.67 * darkness;
}
export function course(
  m: Instance,
  { scan, darkness }: Instruments,
  nav: ReturnType<typeof readout>,
) {
  m.tint = [nav.heading / 360, 0.5 + nav.course / (Math.PI * 2), (nav.range + 1) / 65536];
  m.roughness = scan;
  m.emissive = 1.17 - 0.67 * darkness;
}

export const dialWGSL = /*wgsl*/ `
fn hrTorque(p:vec2f,data:vec3f,gear:f32,px:f32)->vec3f{
 let r=length(p);
 let a=atan2(p.x,p.y);
 let t=clamp(.5+a/4.83,0.,1.);
 let sector=hrInk(abs(a)-2.416,px/80.);
 let ring=hrInk(abs(r-74.)-4.8,px)*sector;
 let ticks=hrInk(abs(fract(t*40.+.5)-.5)-.096,px*.09);
 let scale=hrInk(abs(r-84.)-3.5,px)*ticks*sector;
 let tint=mix(hrSea,hrHeat,data.g);
 let filled=hrInk(t-data.r,.003);
 let outer=tint*ring*(.089+.772*filled)+hrIce*.672*scale;
 let inner=hrInk(abs(r-62.)-2.,px)*sector;
 let hover=step(t,data.b);
 let power=step(1.-t,data.g);
 let shaft=inner*(hrSea*(.074+.714*hover)+hrHeat*power);
 let angle=(data.r-.5)*4.83;
 let pin=vec2f(sin(angle),cos(angle));
 let needle=hrLine(p,pin*55.,pin*82.,2.44,px);
 let unit=hrLabel(p-vec2f(-21.,32.),${label("THR%")},2.1,px);
 let rpm=hrDigits(p,13.8,3u,data.r*100.,true,px);
 let mode=select(${label("CRZ")},${label("VTOL")},data.b>.45);
 let line=hrLabel(p-vec2f(-21.,-34.),select(mode,${label("BURN")},data.g>.32),2.,px);
 let gearLamp=hrBox(p-vec2f(0.,-69.),vec2f(25.,2.),px);
 return hrDark+outer+shaft+hrIce*(rpm+needle)+tint*(line+unit)+hrSea*gearLamp*(.08+.88*gear);
}

fn hrBearing(p:vec2f,data:vec3f,scan:f32,px:f32)->vec3f{
 let r=length(p);
 let a=atan2(p.x,p.y);
 let heading=data.r*6.2831853;
 let course=(data.g-.5)*6.2831853;
 let range=round(data.b*65536.)-1.;
 let fix=range>=0.;
 let degrees=(a+heading)*5.72958;
 let freq=abs(fract(degrees+.5)-.5);
 let main=abs(fract(degrees/9.+.5)-.5);
 let lengthTick=select(4.,8.,main<.05);
 let ticks=hrInk(freq-.062,px*.068)*hrInk(abs(r-80.)-lengthTick,px);
 let card=hrInk(abs(r-69.)-.91,px);
 let pin=vec2f(sin(course),cos(course));
 let across=vec2f(pin.y,-pin.x);
 let offset=p-pin*75.;
 let marker=hrInk(abs(dot(offset,pin))+abs(dot(offset,across))-10.,px);
 let cursor=hrLine(p,pin*51.,pin*65.,1.08,px);
 let sync=scan>.001;
 let value=select(select(data.r*360.,range,fix),scan*100.,sync);
 let count=select(select(3u,5u,fix),3u,sync);
 let score=hrDigits(p,select(10.4,13.5,count==3u),count,value,true,px);
 let mode=select(${label("HDG")},${label("FIX")},fix);
 let tag=hrLabel(p-vec2f(-17.,32.),select(mode,${label("SCN")},sync),2.23,px);
 let meter=hrLabel(p-vec2f(-5.,-32.),select(${label("M")},${label("%")},sync),2.18,px);
 let progress=hrInk(abs(r-60.)-3.2,px)*step(fract(a*.159155+1.),scan);
 let arrow=select(vec3f(0.),hrHeat*(marker+.64*cursor),fix);
 return hrDark+arrow+hrIce*(.529*ticks+score+.42*card)+hrSea*(tag+meter*select(0.,1.,sync||fix)+progress);
}
`;
