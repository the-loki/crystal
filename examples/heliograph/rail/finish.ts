import { claddingWGSL } from "./cladding.ts";
export const railSurfaceWGSL = /*wgsl*/ `
if(materialVariant()>=2200u&&materialVariant()<2300u){
 let layer=u32(.5+10.*f.color.a);
 let footprint=max(length(worldDx),length(worldDy));
 let stone=layer==6u;
 let metal=layer==8u;
 let glass=layer==4u;
 s.occlusion=.955;
 s.roughness=select(select(.414,.316,metal),.76,stone);
 s.metallic=select(.054,.77,metal);
 s.emission=vec3f(0.);
 if(stone){
   let panel=select(f.world.xz,vec2f(f.world.x+.781*f.world.z,f.world.y),abs(s.normal.y)<.7);
   let dust=noise(panel*.175);
   let line=abs(fract(panel.y*.225)-.5);
   let seam=(1.-smoothstep(.012,.037,line))*(1.-smoothstep(.2,2.,footprint));
   s.albedo*=.84+.22*dust+.064*noise(panel*29.)-.141*seam;
 }
 if(layer==1u){
   let fade=1.-smoothstep(.13,.766,footprint);
   let plate=abs(fract(uv.x*.4+.5)-.5);
   let cell=abs(fract(uv.x*6.)-.5);
   let slat=1.-smoothstep(.16,.24,cell);
   let fringe=abs(uv.y-.5);
   let motor=1.-smoothstep(.237,.299,fringe);
   let pin=1.-smoothstep(.025,.057,length(vec2f(plate*2.5,(fringe-.396)*1.36)));
   let plaque=smoothstep(.148,.176,plate)*(1.-smoothstep(.213,.225,plate));
   let center=1.-smoothstep(.025,.065,fringe);
   s.albedo=mix(s.albedo,vec3f(.048,.057,.061),motor);
   s.albedo*=.94-.64*pin*fade-.72*(1.-smoothstep(.007,.025,plate))*fade;
   s.albedo+=motor*vec3f(.164,.148,.136)*mix(.48,slat,1.-smoothstep(.024,.113,uvWidth.x));
   s.albedo+=plaque*fade*smoothstep(.341,.364,fringe)*vec3f(.466,.199,.028);
   s.emission=center*.13*vec3f(.16,.52,.742);
   s.metallic=.615;
 }
 if(layer==2u){
   let v=abs(uv.y-.5);
   let shoulder=smoothstep(.24,.463,v);
   let scratch=noise(vec2f(uv.x*.168,uv.y*41.));
   let bright=smoothstep(.05,.46,scratch*.31+.196);
   let fine=1.-smoothstep(.021,.124,footprint);
   s.albedo=mix(s.albedo,vec3f(.219,.151,.083),shoulder*.81);
   s.albedo*=.893+.161*bright*fine;
   s.metallic=.89;
   s.roughness=.194+.128*shoulder+.063*scratch*fine;
 }
 if(layer==3u){
   let across=abs(uv.y-.5)*15.08;
   let wear=noise(vec2f(uv.x*.54,across*7.));
   let bar=abs(fract(uv.x*.125+.5)-.5);
   let edge=(1.-smoothstep(.079,.167,abs(across-4.84)))*(1.-smoothstep(.16,.55,footprint));
   let join=(1.-smoothstep(.004,.019,bar))*(1.-smoothstep(.13,.57,footprint));
   let deck=smoothstep(4.,4.5,across);
   let plate=abs(fract(uv.x*3.742)-.5);
   let slots=(1.-smoothstep(.071,.2,plate))*(1.-smoothstep(.017,.154,uvWidth.x));
   s.albedo=mix(s.albedo,vec3f(.174,.214,.222),deck);
   s.albedo*=.776+wear*.257-.294*join-deck*.38*slots;
   s.albedo=mix(s.albedo,vec3f(.926,.571,.089),edge);
   s.roughness=.691-.219*deck;
   s.metallic=.127+.315*deck;
 }
 if(layer==7u){
   let fringe=abs(uv.y-.5);
   let seam=abs(fract((uv.x-8.)*.0625+.5)-.5);
   let age=noise(vec2f(uv.x*.183,uv.y*3.31));
   let fog=1.-smoothstep(.17,2.,footprint);
   let lap=1.-smoothstep(.013,.036,seam);
   let rivet=length(vec2f((seam-.048)*16.,(fringe-.354)*5.));
   let cap=(1.-smoothstep(.069,.128,rivet))*fog;
   let stain=noise(vec2f(uv.x*4.53,uv.y*2.74));
   s.albedo*=.836+.256*age+.107*stain-.253*lap-.217*smoothstep(.393,.49,fringe);
   s.albedo+=vec3f(.116,.101,.071)*cap;
   s.roughness=.476+.18*age;
   s.metallic=.295;
 }
 if(glass){s.roughness=.092;s.metallic=.41;s.coat=1.;}
 ${claddingWGSL}
 if(materialVariant()==2231u){
   let ids=array<u32,10>(63u,6u,91u,79u,102u,109u,125u,7u,127u,111u);
   let id=u32(.5+(32./.055)*f.color.b);
   s.albedo.b=.055;
   let p=vec2f((fract(2.*uv.x)-.5)*1.41,uv.y-.5);
   let digit=ids[select(id/10u,id%10u,uv.x>.5)];
   let h=select(select(8u,1u,p.y>0.),64u,abs(p.y)<.185);
   let v=select(select(16u,32u,p.y>0.),select(4u,2u,p.y>0.),p.x>0.);
   let horizontal=max(abs(p.x)-.301,abs(p.y-round(p.y/.364)*.364)-.06);
   let vertical=max(abs(abs(p.x)-.268)-.057,abs(abs(p.y)-.183)-.174);
   let aa=.006+min(.18,uvWidth.y*.571);
   let mark=min(select(1.,horizontal,(digit&h)>0u),select(1.,vertical,(digit&v)>0u));
   let stencil=(1.-smoothstep(-aa,aa,mark))*(1.-smoothstep(.097,.211,uvWidth.y));
   s.albedo=mix(s.albedo,vec3f(.832,.731,.512),stencil);
   s.roughness=.571;
   s.metallic=.265;
   return s;
 }
 if(materialVariant()>=2210u&&materialVariant()<2250u&&layer!=5u){
   let px=max(footprint,max(uvWidth.x,uvWidth.y));
   let detail=1.-smoothstep(.032,.192,px);
   let fine=1.-smoothstep(.006,.047,px);
   let fleck=(noise(uv*68.7)-.5)*fine;
   let mill=(noise(uv*vec2f(2.83,41.7))-.5)*detail;
   let wear=(noise(uv*vec2f(13.1,17.23))-.5)*detail;
   let stain=noise(uv*vec2f(2.86,.49)+wear*.12+mill*.05);
   let drag=noise(uv*vec2f(.31,1.829)+.134*wear);
   let clear=layer==9u;
   let variation=select(select(1.,.682,metal),.298,glass);
   s.albedo*=.881+variation*(.25*(stain-.5)+.158*(drag-.5)+.181*fleck+.133*wear+.086*mill);
   s.roughness=clamp(s.roughness+variation*(.179*(stain-.446)+.025*drag+.119*mill+.075*fleck),.11,.847);
   if(clear){
     s.coat=.278;
     s.coatRoughness=.223+.105*wear;
     s.metallic=.101;
   }
   if(materialVariant()==2232u){s.roughness=.735;s.metallic=.137;}
   if(materialVariant()==2230u){
     let rock=noise(uv*2.196);
     let vein=smoothstep(.566,.823,noise(uv*7.262+.363*rock));
     let dust=smoothstep(.213,.747,rock+.246*wear);
     s.albedo*=.448+.811*dust+.319*wear+.152*fleck;
     s.albedo=mix(s.albedo,vec3f(.233,.148,.106),.824*vein);
     s.roughness=.836-.447*vein;
     s.metallic=.096+.439*vein;
     s.normal=unit(s.normal+vec3f(wear*.412,0.,mill*.365)*detail);
   }
   let shell=materialVariant()<=2213u;
   if(shell&&!glass){
     let repeat=vec2f(3.228,1.32);
     let cell=abs(fract(uv/repeat+vec2f(.473,.26))-.5)*repeat;
     let seal=1.-smoothstep(.008,.026,cell.x);
     let channel=1.-smoothstep(.017,.109,cell.x);
     let joint=(1.-smoothstep(.005,.017,cell.y))*select(.314,.632,metal);
     let pin=length(cell-vec2f(.077,.159));
     let bolt=1.-smoothstep(.02,.047,pin);
     let nick=noise(uv*vec2f(58.1,127.7));
     let chip=smoothstep(.658,.871,nick)*smoothstep(.37,.724,stain)*smoothstep(.1,.681,channel+drag);
     let dust=smoothstep(.34,.91,stain*.6+drag*.4+.146*mill);
     s.albedo*=1.-detail*(.526*seal+.23*channel+.29*joint+.535*bolt);
     s.albedo+=vec3f(.11,.096,.069)*detail*(1.-smoothstep(.016,.027,pin));
     s.albedo=mix(s.albedo,vec3f(.212,.193,.142),.376*fine*chip);
     s.albedo=mix(s.albedo,vec3f(.523,.377,.242),dust*.082);
     s.roughness+=.106*dust;
   }
   let up=vec3f(0,1,0)-s.normal*s.normal.y;
   let across=cross(s.normal,up);
   s.normal=unit(s.normal+variation*(up*(.023*fleck+.021*mill)+across*(.025*wear+.031*fleck)));
   if(glass){
     let stainEdge=smoothstep(.856,1.,abs(uv.y-7.157));
     s.albedo=mix(s.albedo,vec3f(.015,.033,.041),stainEdge*.573);
     s.roughness+=.089*stainEdge+.047*drag;
     s.coatRoughness=.077+.051*stain;
   }
 }
 if(materialVariant()==2253u){
   let stream=vec2f(uv.x*5.7,uv.y*13.+time*select(-8.3,12.31,f.color.b<.025));
   let grain=noise(stream);
   let dust=noise(stream*vec2f(1.3,5.1));
   s.albedo*=.423+.762*grain+.43*dust;
   s.roughness=.794;
   s.occlusion=.78;
   if(grain<.213&&dust<.62){discard;}
 }
 let dark=1.-smoothstep(.214,2.128,frame.radiance.g);
 if(layer==0u){s.emission=s.albedo*dark*select(.323,1.129,depot);}
 if(layer==5u){
   s.emission=s.albedo*(3.3+4.1*f.material.z);
   if(materialVariant()==2262u){
     let wave=.5+.5*cos(time*6.981);
     s.emission=s.albedo*(1.84+f.material.z*wave*3.416);
   }
   if(materialVariant()==2263u){
     let flash=pow(.5+.5*cos(time*4.21+.018*f.world.x),14.);
     s.emission=s.albedo*(1.84+flash*18.243);
   }
 }
 return s;
}
`;
