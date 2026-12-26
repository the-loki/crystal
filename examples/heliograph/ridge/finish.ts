import { wetConcrete } from "../weather/wet.ts";
import { marking } from "./marking.ts";
export const ridgeSurfaceWGSL = /* wgsl */ `
if(materialVariant()>=1800u&&materialVariant()<1900u){
 let code=round(f.color.a*10.);
 let kind=materialVariant();
 // Sample fast moving parts in their UV space. A stationary noise pattern
 // would crawl over the reflector and the cable car as the hardware moves.
 let anchored=kind==1800u||kind==1802u;
 let coord=select(uv*23.,p,anchored);
 let footprint=max(length(worldDx),length(worldDy));
 let detail=1.-smoothstep(.09,.52,footprint);
 let grain=mix(.5,worldNoise(coord*1.37),detail);
 let patina=worldNoise(coord*.17+.42*grain);
 let fine=1.-smoothstep(100.,740.,length(frame.eye.xyz-f.world));
 s.occlusion=.94;
 s.metallic=.14;
 s.roughness=.372+.093*patina;
 s.emission=vec3f(0.);
 s.albedo*=.846+.176*patina+.083*grain;
 if(code==8.) {
   s.metallic=.75;
   s.roughness=.31+.091*patina;
 } else if(code==7.||code==4.) {
   s.metallic=.59;
   s.roughness=.094;
   s.coat=.9;
   s.coatRoughness=.069;
   let cell=select(uv*vec2f(4.,2.),vec2f(f.world.x+f.world.z,f.world.y)*vec2f(.29,.36),anchored);
   let rim=abs(fract(cell)-.5);
   let glass=mix(.81,1.-smoothstep(.402,.463,max(rim.x,rim.y)),fine);
   let tint=mix(.61,worldNoise(floor(cell)*.43),fine);
   s.albedo*=.26+.74*glass;
   s.emission=vec3f(1.,.51,.193)*(.14+.62*tint)*smoothstep(.43,.88,tint)*glass;
 } else if(code==6.) {
   let seams=abs(fract(p*.36)-.5);
   let joint=smoothstep(.449,.493,max(seams.x,seams.y))*detail;
   s.albedo*=.946-.194*joint+.147*grain;
   s.roughness=.84;
   s.metallic=.047;
 } else if(code==5.) {
   s.emission=f.color.rgb*(2.81+f.material.z);
 } else if(kind==1801u&&code==3.){
   let panelUV=uv*vec2f(48.,12.);
   let seam=abs(fract(panelUV)-.5);
   let line=smoothstep(.463,.489,max(seam.x,seam.y));
   let fade=1.-smoothstep(.13,.71,max(uvWidth.x*48.,uvWidth.y*12.));
   let panel=worldNoise(floor(panelUV));
   let screw=1.-smoothstep(.027,.052,length(seam-vec2f(.411,.425)));
   let sector=abs(fract(uv.x*8.+.25)-.5);
   let marker=(1.-smoothstep(.037,.054,uv.y))*(1.-smoothstep(.12,.15,sector));
   s.albedo*=.83+.18*panel-(.47*line+.69*screw)*fade;
   s.albedo=mix(s.albedo,vec3f(.78,.092,.019),marker*fade);
   let aperture=abs(uv.y-fract(time*.331));
   let signal=1.-smoothstep(.024,.065,aperture);
   s.emission=vec3f(.053,.512,.73)*signal*f.material.z*1.4;
   s.metallic=.35;
   s.roughness=.331;
 }
 if(kind==1803u&&code==2.){
   let band=abs(uv.y-.5);
   let uvSpan=max(uvWidth.x,uvWidth.y);
   let cell=abs(fract(uv.x*24.)-.5);
   let stripe=1.-smoothstep(.041,.045+uvSpan,abs(band-.226));
   let ring=1.-smoothstep(.003,.005+uvSpan,abs(band-.296));
   let seam=smoothstep(.434,.491,cell)*(1.-smoothstep(.007,.028,uvSpan));
   let gore=abs(fract(uv.x*4.+.25)-.5);
   let panel=1.-smoothstep(.19,.196+uvSpan,gore);
   let foil=(1.-smoothstep(.16,.175+uvSpan,band))*panel;
   let trim=mix(vec3f(.85,.05,.008),vec3f(.993,.401,.021),saturate(3.*(f.material.y-.23)));
   let weave=abs(fract(vec2f(uv.x*144.,uv.y*72.))-.5);
   let cellLine=smoothstep(.431,.497,max(weave.x,weave.y))*(1.-smoothstep(.002,.01,uvSpan));
   s.albedo=mix(s.albedo,trim,max(max(stripe,ring),smoothstep(.342,.35,band)));
   s.albedo=mix(s.albedo,vec3f(.034,.11,.162)+.061*cellLine,foil);
   s.albedo*=1.-.57*seam;
   s.roughness=.42-.13*foil;
   s.metallic=max(f.material.y,.69*foil);
   s.coat=.46;
   let scatter=saturate(-dot(s.normal,frame.sun.xyz))*frame.radiance.rgb;
   s.emission=s.albedo*(.038+.049*scatter)*(1.-.88*foil);
 }
 ${marking}
 ${wetConcrete}
 return s;
}
`;
