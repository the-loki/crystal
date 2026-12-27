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
    // One signed weight fits below half a layer interval. Adjacent vertices
    // fade between the warm throttle and the cooler navigation instruments.
    const dial = (y + 0.493) ** 2 + (z + 1.013) ** 2;
    const nav = 1 / (1 + 43 * ((x - 0.557) ** 2 + dial));
    const warm = 1 / (1 + 43 * ((x + 0.557) ** 2 + dial));
    const panel =
      1 / (1 + 31 * (Math.max(0, Math.abs(x) - 0.289) ** 2 + (y + 0.512) ** 2 + (z + 1.078) ** 2));
    const approach =
      1 / (1 + 26 * (Math.max(0, Math.abs(x) - 0.156) ** 2 + (y + 0.813) ** 2 + (z + 0.776) ** 2));
    const cool = Math.max(panel, approach, nav);
    v[i + 11] = layer * 0.1 + 0.032 * (cool - warm);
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
 let haze=(noise(uv*32.1)-.5)*(1.-smoothstep(.007,.022,footprint));
 let grain=(noise(uv*289.)-.5)*fine;
 let polish=(noise(vec2f(uv.x*18.718,uv.y*456.8+2.7*haze))-.5)*(1.-smoothstep(.00072,.0021,footprint));
 let streaks=(noise(vec2f(uv.x*109.,uv.y*15.8))-.5)*baseDetail;
 let rub=smoothstep(.148,.357,.64*haze-.271*streaks+.34*grain);
 let metalTone=select(0.,.252*polish+.026*rub,metal);
 s.albedo*=1.+.122*haze+.173*grain+.085*streaks+metalTone;
 s.albedo+=vec3f(.006,.0048,.0031)*rub;
 s.roughness=select(select(.553,.72,grip),.382,metal)+.136*grain+.092*streaks-.053*rub;
 s.metallic=select(.076,.758,metal);
 s.occlusion=select(.716,.53,grip);
 s.emission=vec3f(0.);
 if(fabric){
  let weave=(uv.x+vec2f(uv.y,-uv.y))*632.;
  let tow=sin(weave.x*1.26)*sin(weave.y*1.26)*fine;
  s.albedo*=1.+.121*tow;
  s.coat=.093;
  s.coatRoughness=.424+.047*tow;
  s.roughness+=.064*tow;
 }
 if(paint){
  s.roughness=.351+.057*grain;
  s.coat=.422;
  s.coatRoughness=.245+.052*grain;
 }
 if(metal||paint){
  let cut=smoothstep(.32,.435,polish-.093*grain)*baseDetail;
  s.albedo+=cut*vec3f(.054,.049,.046);
  let grazing=smoothstep(.002,.01,footprint);
  s.roughness=clamp(s.roughness+.14*polish+.12*cut,.218+.168*grazing,.72);
  s.coatRoughness=max(s.coatRoughness,.167+.164*grazing);
 }
 if(layer==3u){s.coat=.453;s.coatRoughness=.13;s.occlusion=.93;s.roughness=.228;s.metallic=.46;s.emission=vec3f(.002,.018,.021);return s;}
 if(layer==5u){s.emission=s.albedo*(1.36-.59*dark);s.albedo*=.013;return s;}
 let source=(f.color.a-f32(layer)*.1)*31.25;
 let bounce=saturate(abs(source));
 let spill=mix(vec3f(.252,.124,.047),vec3f(.057,.184,.236),smoothstep(-.14,.14,source));
 let edge=1.-saturate(dot(unit(frame.eye.xyz-f.world),s.normal));
 s.emission=s.albedo*(spill*bounce*mix(.59,.263,dark)+mix(.083,.009,dark));
 s.emission+=spill*edge*bounce*.018;
 `,
});
