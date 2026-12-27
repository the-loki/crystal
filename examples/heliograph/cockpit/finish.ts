import type { MeshData, SurfaceProgram } from "@crystal/renderer";
import { lettering } from "./placards.ts";
import { matrix } from "./vectors.ts";

// The casting is one rigid assembly. Sample in its own coordinates, including
// across splits in the vertex normals. The layer tag also carries soft spill.
export function finish({ vertices: v }: MeshData) {
  for (let i = 0; i < v.length; i += 12) {
    const layer = Math.round(v[i + 11] * 10);
    if (layer === 4) continue;
    const x = v[i],
      y = v[i + 1],
      z = v[i + 2];
    v[i + 6] = x + 0.658 * z;
    v[i + 7] = y - 0.431 * z;
    const bezel = Math.abs(x) < 0.39 ? 1 : 0.72;
    const blue = bezel * Math.exp(-Math.abs(y + 0.501) * 6 - Math.abs(z + 1.06) * 3);
    const rim = Math.exp(-Math.abs(y + 0.398) * 13 - Math.abs(Math.abs(x) - 0.948) * 4);
    v[i + 11] = layer * 0.1 + Math.max(blue, rim) * 0.032;
  }
}

export const interior: SurfaceProgram = () => ({
  functions: matrix + lettering,
  body: /*wgsl*/ `
 if(materialVariant()==2402u||materialVariant()==2405u){
  let progress=materialVariant()==2405u&&f.material.x>.001&&f.material.y<.5;
  if(progress&&f.material.x<f.color.a){s.emission*=.052;s.albedo*=.07;}
  s.albedo*=.162;s.roughness=.416;s.metallic=.23;s.occlusion=1.;return s;
 }
 let layer=u32(.5+10.*f.color.a);
 let dark=f.material.y;
 if(layer==4u){
  let id=u32(.5+f.color.r*64.);
  let cut=hrMark(uv,id,uvWidth.y);
  if(cut<.03){discard;}
  let mark=select(vec3f(.793,.785,.68),vec3f(.94,.346,.086),id==0u);
  s.emission=mark*mix(.56,.14,dark)*cut;
  s.albedo=mark*.52*cut;
  s.occlusion=1.;
  s.roughness=.52;
  s.metallic=.16;
  return s;
 }
 let metal=layer==8u;
 let grip=layer==1u;
 let paint=layer==9u;
 let fabric=layer==2u;
 let footprint=max(uvWidth.x,uvWidth.y);
 let fine=1.-smoothstep(.0013,.0035,footprint);
 let baseDetail=1.-smoothstep(.0025,.009,footprint);
 let haze=noise(uv*32.1)-.5;
 let grain=(noise(uv*289.)-.5)*baseDetail;
 let polish=(noise(vec2f(uv.x*18.718,uv.y*456.8+2.7*haze))-.5)*fine;
 let streaks=(noise(vec2f(uv.x*109.,uv.y*15.8))-.5)*baseDetail;
 let rub=smoothstep(.148,.357,.64*haze-.271*streaks+.34*grain);
 let metalTone=select(0.,.252*polish+.026*rub,metal);
 s.albedo*=1.+.122*haze+.173*grain+.085*streaks+metalTone;
 s.albedo+=vec3f(.006,.0048,.0031)*rub;
 s.roughness=select(select(.541,.72,grip),.332,metal)+.136*grain+.092*streaks-.053*rub;
 s.metallic=select(.076,.758,metal);
 s.occlusion=select(.716,.53,grip);
 s.emission=vec3f(0.);
 if(fabric){
  let weave=(uv.x+vec2f(uv.y,-uv.y))*632.;
  let tow=sin(weave.x*1.26)*sin(weave.y*1.26)*fine;
  s.albedo*=1.+.198*tow;
  s.coat=.13;
  s.coatRoughness=.337+.068*tow;
  s.roughness+=.106*tow;
 }
 if(paint){
  s.roughness=.351+.057*grain;
  s.coat=.422;
  s.coatRoughness=.245+.052*grain;
 }
 if(metal||paint){
  let cut=smoothstep(.32,.435,polish-.093*grain)*baseDetail;
  s.albedo+=cut*vec3f(.054,.049,.046);
  s.roughness=clamp(s.roughness+.14*polish+.12*cut,.198,.72);
 }
 if(layer==3u){s.coat=.453;s.coatRoughness=.13;s.occlusion=.93;s.roughness=.228;s.metallic=.46;s.emission=vec3f(.002,.018,.021);return s;}
 if(layer==5u){s.emission=s.albedo*(1.36-.59*dark);s.albedo*=.013;return s;}
 let bounce=clamp((f.color.a-f32(layer)*.1)*31.25,0.,1.);
 let spill=vec3f(.063,.175,.231);
 let edge=1.-saturate(dot(unit(frame.eye.xyz-f.world),s.normal));
 s.emission=s.albedo*(spill*bounce*mix(.41,.124,dark)+mix(.093,.008,dark));
 s.emission+=vec3f(.002,.004,.006)*edge*bounce*.45;
 `,
});
