import type { Instance } from "@crystal/renderer";
import { axial, Frame } from "../solar/frame.ts";
import {
  alloy,
  basalt,
  carbon,
  cyan,
  gasket,
  honey,
  housing,
  porcelain,
  rim,
  sides,
  softPanel,
} from "./case.ts";
import { stud } from "./hardware.ts";
import { mark } from "./placards.ts";
import type { Instruments, readout } from "./state.ts";
import { label } from "./vectors.ts";

function mount(f: Frame, part: Frame) {
  f.add(part.finish(), [0, -0.813, -0.776], [-0.846, 0, 0]);
}

function selector(f: Frame, x: number, y: number, notch: number) {
  f.drum([x, y, 0.022], 0.029, 0.032, gasket, 0.029, 20, axial);
  f.drum([x, y, 0.041], 0.024, 0.018, alloy, 0.021, 18, axial);
  f.drum([x, y, 0.057], 0.021, 0.032, carbon, 0.018, 14, axial);
  f.block(
    [x + 0.008 * Math.sin(notch), y + 0.008 * Math.cos(notch), 0.074],
    [0.005, 0.013, 0.004],
    porcelain,
    0,
    [0, 0, -notch],
  );
}

export function computer(frame: Frame) {
  const f = new Frame();
  housing(f, 0.329, 0.219, 0.213, 0.051, carbon, 0.021);
  rim(f, 0.319, 0.213, 0.019, 0.044, 0.013, 0.016, basalt);
  rim(f, 0.253, 0.142, 0.015, 0.018, 0.015, 0.014, alloy);
  rim(f, 0.243, 0.137, 0.024, 0.015, 0.012, 0.014, gasket);
  for (const s of sides) {
    for (const v of sides) {
      selector(f, s * 0.278, v * 0.081, s * (1.8 + v * 0.861));
      stud(f, s * 0.281, v * 0.164, 0.011, 0.011);
    }
    for (let j = 0; j < 5; j++) {
      const x = s * (0.071 + j * 0.039);
      f.block([x, -0.167, 0.017], [0.032, 0.031, 0.028], basalt, 0.004);
      f.block(
        [x, -0.161, 0.031],
        [0.013, 0.005, 0.004],
        j === 0 ? honey : j === 3 ? cyan : porcelain,
      );
      f.block([x, 0.168, 0.015], [0.033, 0.014, 0.015], gasket);
      f.block([x, 0.168, 0.023], [0.023, 0.005, 0.004], j === 4 ? cyan : basalt);
    }
    f.pipe(
      [
        [s * 0.262, -0.179, 0.016],
        [s * 0.269, -0.16, 0.08],
        [s * 0.284, -0.121, 0.072],
        [s * 0.29, -0.101, 0.015],
      ],
      0.009,
      alloy,
      8,
    );
  }
  f.add(mark("NAV", 0.017), [0, 0.169, 0.009]);
  f.add(mark("GYRO", 0.013), [0, -0.169, 0.009]);
  mount(frame, f);
}

export function repeater() {
  const f = new Frame(),
    g = new Frame();
  g.add(softPanel(0.469, 0.253, [1, 1, 1]), [0, 0, 0.014]);
  mount(f, g);
  return f.finish();
}
export function approach(
  m: Instance,
  { eye, flight, target, darkness }: Instruments,
  nav: ReturnType<typeof readout>,
) {
  m.tint = [0.5 + eye[1] / 16384, 0.5 + flight.climb / 512, 0.5 + nav.course / (2 * Math.PI)];
  m.roughness = (nav.range + 1) / 65536;
  m.metallic = 0.5 + ((target?.[1] ?? eye[1]) - eye[1]) / 16384;
  m.emissive = 1.08 - 0.604 * darkness;
}

export const approachWGSL = /*wgsl*/ `
fn hrPolar(p:vec2f,range:f32,height:f32,course:f32,px:f32)->vec3f{
 let r=length(p);
 let valid=range>=0.;
 let ground=sqrt(max(0.,range*range-height*height));
 let outer=exp2(ceil(log2(max(1.,ground/50.))))*50.;
 let spacing=hrInk(abs(fract((r+10.)/20.)-.5)*20.-.74,px)*step(7.,r);
 let edge=hrInk(abs(r-81.)-1.,px);
 let grid=hrInk(min(abs(p.x),abs(p.y))-.76,px);
 let nose=hrLine(vec2f(abs(p.x),p.y),vec2f(0.,6.),vec2f(7.,-5.),1.7,px);
 let q=vec2f(sin(course),cos(course))*ground/outer*80.;
 let path=hrLine(p,vec2f(0.),q+vec2f(.0001,.0001),.83,px)*step(8.,r);
 let d=p-q;
 let aim=hrInk(abs(abs(d.x)+abs(d.y)-8.)-1.23,px);
 let value=hrDigits(p-vec2f(0.,-99.),7.7,5u,outer,true,px);
 let net=hrSea*((grid*.183+spacing*.29)*step(r,80.)+.61*edge);
 let fix=hrHeat*(aim+.5*path)+hrIce*value;
 return hrDark+net+hrIce*nose+select(vec3f(0.),fix,valid);
}
fn hrApproach(uv:vec2f,vals:vec3f,fix:vec2f,px:f32)->vec3f{
 let p=(uv-.5)*vec2f(469.,253.);
 let range=round(fix.x*65536.)-1.;
 let delta=(fix.y-.5)*16384.;
 if(abs(p.x)<98.){return hrPolar(p,range,delta,(vals.z-.5)*6.283185,px);}
 let left=p.x<0.;
 let x=select(161.,-161.,left);
 let aux=select((vals.x-.5)*16384.,(vals.y-.5)*512.,left);
 let offset=vec2f(p.x-x,p.y);
 let low=hrLabel(offset+vec2f(21.,85.),select(${label("M")},${label("M/S")},left),2.48,px);
 let tag=hrLabel(offset-vec2f(-21.,86.),select(${label("ALT")},${label("V/S")},left),2.68,px);
 let digits=hrDigits(offset-vec2f(5.,0.),15.1,select(4u,3u,left),abs(aux),true,px);
 let shift=hrBox(offset+vec2f(43.,0.),vec2f(7.,1.42),px);
 let rise=hrBox(offset+vec2f(43.,0.),vec2f(1.5,7.),px);
 let signum=select(0.,select(max(shift,rise),shift,aux<-.5),left);
 let bars=hrBox(abs(offset)-vec2f(0.,46.),vec2f(52.,1.12),px);
 let ink=select(hrIce,hrHeat,aux< -18.&&left);
 return hrDark+ink*(digits+signum)+hrSea*(low+tag+.5*bars);
}
`;
