import { alloy } from "./alloy.ts";
import { dial } from "./dial.ts";
import { erosion } from "./erosion.ts";
import { dustWGSL } from "./sand.ts";
export const ergSurfaceWGSL = /*wgsl*/ `
{
 let kind=materialVariant();
 if(kind>=1950u && kind<=1999u){
   let layer=u32(.5+f.color.a*10.);
   let pixel=max(length(worldDx),length(worldDy));
   let q=f.world.xz-vec2f(11712.,12544.);
   ${dustWGSL}
   ${erosion}
   s.occlusion=.951;
   s.roughness=.426;
   s.metallic=select(.036,.71,layer==8u);
   s.emission=vec3f(0.);
   ${alloy}
   if(layer==5u){
    s.emission=s.albedo*(3.6+6.4*f.material.z);
   }
   if(kind==1951u||kind==1955u){
    let n=unit(frame.eye.xyz-f.world);
    s.normal=select(s.normal,-s.normal,dot(s.normal,n)<0.);
    let rim=saturate(dot(-s.normal,unit(frame.sun.xyz)));
    let belt=abs(fract(uv.y*10.)-.5);
    let threads=abs(fract(uv.x*19.0)-.5);
    let pitch=max(uvWidth.x,uvWidth.y);
    let seam=smoothstep(.472,.498,belt)*(1.-smoothstep(.009,.023,pitch));
    let cord=smoothstep(.453,.498,threads)*(1.-smoothstep(.005,.037,pitch));
    let wear=noise(uv*vec2f(24.,151.));
    let cut=abs(uv.y-.767-uv.x*.108);
    let insignia=1.-smoothstep(.031,.033,cut);
    let crest=1.-smoothstep(.005,.006,abs(cut-.047));
    let mark=select(.0,saturate(insignia+crest),f.color.r>.72&&f.color.g<.55);
    var painted=mix(s.albedo,vec3f(.067,.127,.125),mark);
    if(kind==1955u){
      let face=uv-vec2f(.447,.481);
      let emblem=face*vec2f(.828,1.51);
      let orbit=length(emblem);
      let swash=fract(atan2(emblem.y,emblem.x+.00001)*.4774648+orbit*1.786);
      let spiral=(1.-smoothstep(.238,.266,abs(swash-.5)))*smoothstep(.032,.04,orbit)*(1.-smoothstep(.197,.215,orbit));
      let circle=1.-smoothstep(.008,.014,abs(orbit-.247));
      let shoulder=abs(uv.y-.852+.108*uv.x);
      let braid=1.-smoothstep(.023,.028,shoulder);
      let leech=1.-smoothstep(.017,.021,abs(uv.x-.047));
      let stamp=max(max(spiral,circle),max(leech,braid));
      let gilt=select(vec3f(.041,.106,.129),vec3f(.93,.719,.384),f.color.g<.42);
      let hem=step(.72,uv.y)*step(.14,uv.x)*smoothstep(.327,.423,abs(fract((uv.x+uv.y)*17.)-.5));
      let canvas=mix(s.albedo*.916,vec3f(.023,.073,.086),saturate(insignia+crest));
      painted=mix(canvas,gilt,stamp*(.893+.1*wear)-.045*hem);
    }
    let strain=.76+.073*cos(uv.x*43.98)+.118*wear+.093*sin(19.*uv.y)-.219*seam-.164*cord;
    s.albedo=painted*strain;
    s.emission=s.albedo*frame.radiance.rgb*(.005+.082*rim);
    let night=1.-smoothstep(.21,2.06,frame.radiance.g);
    let rimLight=pow(abs(uv.x*2.-1.),6.);
    let ripple=.83+.167*cos(7.63*uv.y+.417*time);
    let pool=.021+.079*rimLight+.196*pow(seam,2.);
    s.emission+=night*ripple*pool*s.albedo*vec3f(1.,.812,.747);
    s.roughness=.692;
   }
   if(kind==1953u&&layer==5u){
     let wave=pow(.5+.5*cos(q.y*.327-time*4.71),6.);
     s.emission=s.albedo*(.26+f.material.z*(1.14+5.629*wave));
   }
   ${dial}
   return s;
 }
}
`;
