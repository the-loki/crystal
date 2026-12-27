import { solarSite } from "./frame.ts";
import { steamSurfaceWGSL } from "./steam.ts";
export const solarSurfaceWGSL = /* wgsl */ `
if(materialVariant()==1400u || materialVariant()==1404u || materialVariant()==1407u || materialVariant()==1409u){
 let code=round(f.color.a*10.);
 let grain=noise(p*1.31);
 let wear=noise(p*.079+.28*grain);
 s.emission=vec3f(0.);
 s.occlusion=.96;
 s.albedo*=.836+.18*wear+.082*grain;
 s.roughness=.38+grain*.081;
 s.metallic=.15;
 if(code>=8.){
   let striped=vec2f(f.world.x+f.world.z,f.world.y)*vec2f(.094,.137);
   let distance=length(frame.eye.xyz-f.world);
   let extent=clamp(distance*.000103,.014,.48);
   let seam=abs(fract(striped)-.5);
   let join=min(seam.x,seam.y);
   let dark=(1.-smoothstep(0.,extent,join))*.019/extent;
   let oil=noise(striped*vec2f(6.5,.31));
   let down=saturate(.65-s.normal.y);
   s.albedo*=1.-down*(.25*oil+.67*dark);
 }
 if(code==1.){
   let rib=abs(fract(uv.x*62.)-.5);
   let flow=noise(vec2f(uv.x*70.,f.world.y*.052));
   let pitting=noise(vec2f(uv.x*196.,f.world.y*.91));
   let stain=smoothstep(.57,.91,flow+.15*pitting);
   s.albedo*=.81+.09*pitting+.26*wear;
   s.albedo*=1.-.21*smoothstep(.421,.492,rib)*(1.-smoothstep(.12,.86,uvWidth.x*62.));
   s.albedo=mix(s.albedo,vec3f(.209,.124,.091),stain*.34);
   s.metallic=.047;
   s.roughness=.718;
 }else if(code==2.){
   let d=abs(uv.x);
   let radius=clamp(max(uvWidth.x,uvWidth.y)*.6,.075,1.4);
   let tiles=uv/9.;
   let seam=abs(fract(tiles)-.5);
   let joint=1.-smoothstep(.04,.09+radius,(.5-max(seam.x,seam.y))*9.);
   let track=abs(fract((uv.x+28.)/56.)-.5)*56.;
   let stain=1.-smoothstep(.68,2.4,abs(track-3.45));
   let stripe=1.-smoothstep(.3,.63+radius,abs(track-16.));
   let chevron=abs(fract((uv.y+uv.x)*.117)-.5);
   let barrier=step(72.,d)*step(d,79.)*smoothstep(.19,.25,chevron);
   let edge=1.-smoothstep(.37,.69+radius,abs(d-70.));
   var amber=stripe*step(uv.y,39.)+barrier;
   var white=edge;
   if(f.color.r>.1 && uv.y>39.){
     let offset=uv-vec2f(0.,92.);
     let r=length(offset);
     let spoke=min(abs(offset.x),abs(offset.y));
     let dial=abs(fract(atan2(offset.x,offset.y)*3.8197186)-.5);
     white+=1.-smoothstep(.62,1.+radius,min(abs(r-38.),abs(r-13.5)));
     white+=step(17.,r)*step(r,35.)*(1.-smoothstep(.54,1.23+radius,spoke));
     amber+=step(40.,r)*step(r,45.)*(1.-smoothstep(.29,.389,dial));
   }else{
     let left=1.-smoothstep(.22,.49+radius,track);
     white+=step(.32,fract(uv.y/11.))*left;
     amber+=step(39.,uv.y)*step(uv.y,131.)*(1.-smoothstep(.34,.78+radius,abs(d-53.)));
     white+=step(d,70.)*step(.43,chevron)*(1.-smoothstep(2.3,2.62+radius,abs(uv.y-134.)));
   }
   let paint=.92-.44*wear-.23*grain;
   s.albedo*=.86+.19*hash(floor(tiles))-.29*stain-.28*joint*min(1.,.15/radius);
   s.albedo=mix(s.albedo,vec3f(.914,.748,.575),saturate(white)*paint);
   s.albedo=mix(s.albedo,vec3f(1.,.393,.029),saturate(amber)*paint);
   s.roughness=.78+.092*grain;
   s.metallic=.02;
 }else if(code==3.){
   let facing=abs(s.normal.y);
   let rib=1.-smoothstep(.1,.38,abs(fract(f.world.y*.711)-.5));
   let fine=1.-smoothstep(96.,692.,length(f.world-frame.eye.xyz));
   let drip=noise(vec2f(f.world.x+f.world.z,f.world.y*.082));
   s.albedo*=.84+fine*mix(.39*rib-.32*drip,0.,facing);
   s.metallic=.59;
   s.roughness=.38+.13*wear;
 }else if(code==4.){
   let cell=vec2f(f.world.x+f.world.z,f.world.y)*vec2f(.297,.32);
   let lit=hash(floor(cell*vec2f(.25,1.)));
   let seam=abs(fract(cell)-.5);
   let pane=1.-smoothstep(.374,.45,max(seam.x,seam.y));
   s.albedo*=.35+.65*pane;
   s.metallic=.62;
   s.roughness=.12;
   s.emission=vec3f(1.,.63,.281)*(.103+.493*lit)*smoothstep(.36,.89,lit)*pane;
 }else if(code==8.){
   s.metallic=.79;
   s.roughness=.284+.171*wear;
 }else if(code==7.){
   s.metallic=.56;
   s.roughness=.085;
   s.coat=1.;
   if(materialVariant()==1404u){
     let d=uv.y;
     s.albedo=mix(vec3f(.013,.021,.037),vec3f(.042,.217,.243),d);
     s.emission=vec3f(.016,.042,.065)*(.841+.15*cos(28.*d));
   }
 }else if(code==6.){
   s.roughness=.78;
   s.metallic=.03;
 }else if(code==5.){
   s.emission=f.color.rgb*(3.2+f.parameter);
   if(materialVariant()==1409u){
     s.emission=f.color.rgb*(.15+f.parameter*7.11);
   }
 }
}else if(materialVariant()==1401u){
 let rows=vec2f(10.,6.);
 let edge=abs(fract(uv*rows)-.5);
 let bar=max(edge.x,edge.y);
 let fade=1.-smoothstep(.12,.5,max(uvWidth.x*rows.x,uvWidth.y*rows.y));
 let grid=(1.-smoothstep(.451,.49,bar))*fade+1.-fade;
 let part=hash(floor(uv*rows));
 let reflection=hash(floor(f.world.xz/58.));
 let glass=f.color.a>.94;
 s.albedo*=mix(.27,1.,grid)*(.846+reflection*.18+.076*part);
 s.roughness=select(.48,.077+.014*part,glass);
 s.metallic=select(.48,.93,glass);
 s.occlusion=select(.76,1.,glass);
 if(!glass){
   let plate=abs(uv-.5);
   let shaft=(1.-smoothstep(.029,.057,plate.y))*(1.-smoothstep(.257,.30,plate.x));
   let truss=1.-smoothstep(.001,.026,abs(plate.x-.994*plate.y));
   s.albedo=mix(s.albedo,vec3f(.759,.113,.022),shaft);
   s.albedo*=1.-.57*truss;
 }
}else if(materialVariant()==1402u){
 let q=f.world.xz;
 let age=noise(q*.043);
 let grit=noise(q*1.23);
 let pigment=noise(q*.012+age*.26);
 let distance=length(f.world-frame.eye.xyz);
 let fine=1.-smoothstep(121.,1412.,distance);
 s.roughness=.83;
 s.metallic=.018;
 if(f.color.a>.9){
   let d=abs(uv.x);
   let w=clamp(uvWidth.x*.65,.027,1.8);
   let trim=(1.-smoothstep(.0,w,abs(d-8.91)))*min(1.,.323/w);
   let dash=abs(fract(uv.y/18.)-.5);
   let line=(1.-smoothstep(.08,.36+w,abs(d-.323)))*min(1.,.271/w);
   let gritLine=1.-smoothstep(.2,.44,abs(fract(uv.y*.0976)-.5));
   let paint=1.-smoothstep(.334,.673,age*grit*.954);
   let beacon=(1.-smoothstep(.18,.57+w,abs(d-11.57)))*gritLine;
   let tar=vec3f(.041,.046,.047)*(.68+.46*age+.36*grit);
   let tire=1.-smoothstep(.38,1.44,abs(abs(d-4.3)-1.24));
   s.albedo=tar*(1.-.244*tire);
   s.albedo=mix(s.albedo,vec3f(.184,.161,.143),smoothstep(9.7,11.,d));
   s.albedo+=vec3f(.807,.718,.569)*trim*paint;
   s.albedo+=vec3f(.842,.483,.126)*(line*step(.169,dash)+beacon)*paint;
 }else if(f.color.a>.6){
   let slab=q/13.5;
   let seam=abs(fract(slab)-.5);
   let spread=clamp(distance*.000051,.012,.21);
   let divider=(1.-smoothstep(.002,spread,.5-max(seam.x,seam.y)))*.012/spread;
   let panel=hash(floor(slab));
   s.albedo=f.color.rgb*(.48+.22*pigment+.14*grit+.15*panel-.42*fine*divider);
 }else{
   let worn=noise(q*.21);
   let streak=noise(q*vec2f(.083,.011));
   s.albedo=f.color.rgb*(.63+.23*grit+.19*pigment+.11*streak-.25*worn);
 }
}else if(materialVariant()==1403u){
 let cells=abs(fract(uv*vec2f(48.,6.))-.5);
 let join=1.-smoothstep(.427,.497,max(cells.x,cells.y));
 let rib=1.-smoothstep(.31,.45,cells.x);
 let hot=vec3f(1.,.306,.038)+vec3f(.32,.48,.37)*rib;
 let response=smoothstep(.02,.37,min(uv.y,1.-uv.y));
 s.albedo=vec3f(.034,.042,.051);
 s.emission=f.material.z*hot*(.56+.44*join)*(.28+.72*response);
 s.roughness=.39;
 s.metallic=.6;
}else if(materialVariant()==1405u){
 let local=f.world.xz-vec2f(${solarSite[0]}.,${solarSite[2]}.);
 let point=abs(local);
 let r=length(local);
 let theta=atan2(local.x,local.y);
 let t=theta/6.2831853+.5;
 let scan=saturate(f.parameter);
 let mm=clamp(length(f.world-frame.eye.xyz)*.00043,.018,.71);
 let grit=noise(local*5.74);
 let age=noise(local*.336+grit*.3);
 let panel=hash(floor(local*.182));
 let grid=abs(fract(local*.182)-.5);
 let groove=smoothstep(.481,.498,max(grid.x,grid.y));
 let rivet=1.-smoothstep(.006,.021,length(grid-.439));
 let race=abs(r-27.57);
 let gap=abs(fract(t*24.)-.5);
 let trim=(1.-smoothstep(.47-mm*.25,.497,gap))*(1.-smoothstep(1.31,1.62,race));
 let ticks=(1.-smoothstep(.14,.17,abs(fract(t*96.)-.5)))*(1.-smoothstep(.67,.74,abs(r-24.51)));
 let crossbar=1.-smoothstep(.23,.35+mm,min(point.x,point.y));
 let icon=(1.-smoothstep(.68,.79,abs(point.x-3.34)))*step(point.y,6.16)+
      (1.-smoothstep(.04,.71,point.y))*step(point.x,3.46);
 let stencil=1.-smoothstep(.06,.31+mm,abs(r-13.27));
 let mast=1.-smoothstep(.34,.39+mm,abs(point.x-8.16));
 let strip=mast*step(point.y,11.)+crossbar*smoothstep(11.,14.,r)*(1.-smoothstep(22.,23.,r));
 let arrow=1.-smoothstep(.71,.868,abs(point.y-point.x-16.16));
 let paint=saturate(icon+ticks+strip+stencil+arrow*step(point.x,5.));
 s.albedo=vec3f(.036,.054,.072)*(.69+.41*panel+.31*grit)*(1.-.78*groove)+rivet*vec3f(.11,.13,.17);
 s.albedo=mix(s.albedo,vec3f(.593,.136,.024),trim*(.56+.39*grit));
 s.albedo=mix(s.albedo,vec3f(.832,.874,.892),paint*(.68+.29*smoothstep(.01,.57,age)));
 s.metallic=.24;s.roughness=.611+.21*grit;
 let taper=1.-smoothstep(.357,.438,gap);
 let edge=(1.-smoothstep(.166,.26+mm,abs(r-31.42)))*taper;
 let pulses=(1.-smoothstep(.354,.396,gap))*(1.-smoothstep(.276,.359+mm,abs(r-21.362)));
 let echoRadius=13.+7.*fract(time*.33);
 let wave=(1.-smoothstep(.17,.61+mm,abs(r-echoRadius)))*(1.-scan);
 let lamp=mix(vec3f(1.604,.274,.024),vec3f(.06,1.531,2.34),step(t,scan));
 s.emission=lamp*(pulses+edge*.67)+vec3f(.076,.703,1.)*(wave+paint*.119*scan);
}else if(materialVariant()==1406u){
 s.roughness=.341;
 s.metallic=.46;
 s.occlusion=.93;
 if(f.color.a<.3){
   s.emission=vec3f(1.,.883,.608)*1.79;
 }
}
${steamSurfaceWGSL}
`;
