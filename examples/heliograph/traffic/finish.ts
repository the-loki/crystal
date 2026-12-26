import { harbor } from "./routes.ts";
export const trafficSurfaceWGSL = /* wgsl */ `
if(materialVariant()==2000u){
 let u=uv.x;
 let a=6.2831853*(uv.y-.25);
 let skin=uv*vec2f(32.,48.);
 let d=abs(fract(skin)-.5);
 let width=min(.48,max(uvWidth.x*32.,uvWidth.y*48.))+.009;
 let seam=smoothstep(.482-width,.499,max(d.x,d.y))*.038/(.038+width);
 let rib=smoothstep(.358,.5,d.y)*(1.-smoothstep(.25,.6,width));
 let grain=worldNoise(uv*vec2f(1367.,1024.));
 let panel=hash(floor(skin));
 let wash=worldNoise(uv*vec2f(221.,44.));
 let cuff=u+.029*sin(a);
 let pearl=vec3f(.807,.79,.69);
 let blue=vec3f(.019,.092,.129);
 let oxide=vec3f(.743,.083,.023);
 var coat=pearl;
 if(u<.22||u>.90){coat=blue;}
 if(abs(u-.224)<.023||abs(u-.25)<.0035){coat=oxide;}
 let belt=smoothstep(.52,.57,-sin(a));
 coat=mix(coat,blue,belt);
 if(abs(cuff-.69)<.048||abs(cuff-.755)<.005){coat=oxide;}
 if(abs(cuff-.797)<.007){coat=blue;}
 if(abs(u-.889)<.004){coat=vec3f(.953,.417,.067);}
 // Hull arc coordinates in metres. Mirror the baseline on the port side.
 let x=-282.*cos(3.14159265*u);
 let y=sin(a)*71.;
 let lead=sign(cos(a))*(x+35.)-.087*y;
 let aa=clamp(max(uvWidth.x*893.,uvWidth.y*456.)*.68,.18,6.);
 if(abs(lead)<123.&&abs(y)<33.){
  let glyph=round(lead/26.);
  let pos=vec2f(lead-26.*glyph,y-9.);
  let q=abs(pos);
  let edge=max(q.x-10.,q.y-14.);
  let uprights=10.-q.x;
  let left=pos.x+10.;
  let floorBar=pos.y+14.;
  let apex=abs(q.x+pos.y*.258-4.61)-2.43;
  var ink=15.;
  switch i32(glyph)+4 {
   case 0:{ink=min(left,floorBar)-4.41;}
   case 1:{ink=min(left,min(14.-q.y,q.y+2.27))-4.41;}
   case 2:{ink=abs(q.x-pos.y*.258-4.61)-2.43;}
   case 3:{ink=q.x-2.98;}
   case 4,7:{ink=min(apex,max(q.x-6.1,abs(pos.y+4.)-1.96));}
   case 5:{ink=min(q.x-2.73,9.76-pos.y);}
   case 6:{ink=min(uprights-4.46,q.y-2.18);}
   case 8:{ink=min(uprights-4.51,abs(pos.x+pos.y*.551)-2.47);}
   default:{}
  }
  let name=1.-smoothstep(-aa,aa,max(ink,edge));
  let rule=max(abs(lead)-114.,abs(y+11.9)-.97);
  let redline=1.-smoothstep(-aa,aa,rule);
  coat=mix(mix(coat,oxide,redline),blue,name);
 }
 if(abs(cuff-.69)<.052&&abs(y)<36.){
  let mark=vec2f((cuff-.69)*749.,y-2.);
  let dist=length(mark);
  let circle=abs(dist-19.7)-3.52;
  let q=abs(mark);
  let transit=min(q.y+.151*q.x-4.5,q.x+.24*q.y-3.44);
  let star=max(transit,max(q.x-29.,q.y-15.9));
  let stamp=min(max(circle,5.6-q.y),min(star,q.x+q.y-10.6));
  coat=mix(coat,pearl,1.-smoothstep(-aa,aa,stamp));
 }
 let weave=.717+.077*panel+.12*grain+.162*wash-.15*seam-.092*rib;
 s.albedo=coat*weave;
 s.occlusion=.983-.58*seam;
 s.roughness=.398+.197*wash;
 s.metallic=.114;
 s.coat=.269;
 s.coatRoughness=.31;
 s.emission=vec3f(0.);
 return s;
}
if(materialVariant()==2012u){
 let fabric=uv*vec2f(16.,12.);
 let seams=abs(fract(fabric)-.5);
 let w=clamp(max(uvWidth.x*16.,uvWidth.y*12.),.009,.46);
 let thread=smoothstep(.49-w,.5,max(seams.x,seams.y))*.031/(w+.031);
 let gore=abs(fract(fabric.x)-.5);
 let v=uv.y;
 let gold=vec3f(.972,.388,.032);
 let red=vec3f(.81,.057,.019);
 let white=vec3f(.894,.843,.677);
 let blue=vec3f(.015,.076,.101);
 var paint=gold;
 if(v<.32||v>.75){paint=red;}
 if(abs(v-.614)<.04||abs(v-.338)<.029||abs(v-.782)<.011){paint=blue;}
 if(abs(v-.495)<.075){
  let cell=vec2f(uv.x*20.,(v-.42)*13.333);
  let dark=fract(.5*(floor(cell.x)+floor(cell.y)))<.4;
  paint=select(white,blue,dark);
 }
 if(abs(v-.398)<.011||abs(v-.698)<.021||abs(v-.866)<.011){paint=white;}
 let weave=worldNoise(uv*vec2f(434.,291.));
 s.albedo=paint*(.867+.13*weave+.08*hash(floor(fabric))-.17*gore-.37*thread);
 s.roughness=.448;
 s.metallic=.06;
 s.coat=.34;
 s.coatRoughness=.34;
 return s;
}
if(materialVariant()==2014u){
 let age=(uv.y+f.material.z)/3.;
 let drift=age*42.-time*21.;
 let flow=noise(vec2f(sin(uv.x*6.283)*1.37,drift));
 let view=unit(frame.eye.xyz-f.world);
 let fresnel=max(.008,dot(view,s.normal));
 let core=1.-smoothstep(0.,.126,age);
 let density=(.117+.27*flow)*pow(fresnel,1.81)*(1.-smoothstep(.057,.956,age));
 s.emission=mix(vec3f(.073,.13,.188)+.104*frame.radiance.rgb,vec3f(.26,1.89,3.14),core);
 s.albedo=vec3f(0.);
 s.metallic=1.;
 s.roughness=1.;
 s.opacity=density*(.673+.56*core);
 return s;
}
if(materialVariant()==2002u){
 let seam=1.-smoothstep(.01,.036,abs(fract(uv.y*12.)-.5));
 let base=select(vec3f(.024,.127,.169),vec3f(.733,.746,.691),uv.y>.382);
 let slit=abs(uv.y-.819-.089*cos(uv.x*6.283));
 let stripe=1.-smoothstep(.105,.109,slit);
 let brake=1.-smoothstep(.027,.038,abs(uv.y-.637));
 let red=vec3f(.803,.117,.036);
 let hinge=abs(uv.x-.5);
 let edge=1.-smoothstep(.012,.019,abs(hinge-.174));
 s.albedo=mix(base,red,max(stripe,brake));
 s.albedo*=.714+.29*worldNoise(p*.21)-.24*seam-.61*edge;
 s.metallic=.44;
 s.roughness=.383;
 s.coat=.37;
 return s;
}
if(materialVariant()==2004u){
 let m=round(f.color.a*10.);
 let mask=abs(fract(uv.x*13.)-.5);
 let rib=smoothstep(.16,.296,mask)*(1.-smoothstep(.016,.05,uvWidth.x));
 let edge=1.-smoothstep(.012,.088,min(.5-abs(uv.x-.5),.5-abs(uv.y-.5)));
 let flake=mix(.5,noise(uv*121.),1.-smoothstep(.002,.012,max(uvWidth.x,uvWidth.y)));
 s.albedo*=.884+.18*flake-.156*edge-.225*rib;
 if(m==8.){
  let anode=select(.045,.407,max(max(f.color.r,f.color.g),f.color.b)>.089);
  s.albedo=vec3f(.8,.909,.98)*anode*(.77+.29*flake);
 }
 s.metallic=.49;
 s.roughness=.54-.125*flake;
 return s;
}
if(materialVariant()>=2001u&&materialVariant()<=2016u){
 let code=round(f.color.a*10.);
 let coord=select(p,uv*5.,materialVariant()>=2010u);
 let fleck=noise(coord*2.37);
 let fade=noise(coord*.211);
 s.albedo*=.747+.17*fleck+.226*fade;
 s.metallic=select(.21,.77,code==8.);
 s.roughness=.281+.193*fade;
 s.occlusion=.977;
 if(materialVariant()==2009u&&code==8.&&abs(f.world.y-102.)<.22){
  let plane=f.world.xz-vec2f(${harbor[0]}.,${harbor[2]}.);
  let az=atan2(plane.x,plane.y);
  let r=length(plane);
  let aa=clamp(max(length(worldDx),length(worldDy))*.54,.06,3.);
  let d=abs(plane);
  let posts=max(abs(d.x-11.)-2.92,d.y-16.);
  let bar=max(d.x-11.,d.y-2.22);
  let stroke=min(abs(r-32.)-1.44,min(posts,bar));
  let warning=max(abs(r-46.)-2.59,cos(az*36.)*3.);
  let slab=abs(fract(plane*.11)-.5);
  let cell=1.-smoothstep(.45,.493,max(slab.x,slab.y));
  let tarmac=vec3f(.073,.103,.122)*(.81+.15*fleck+.22*cell);
  s.albedo=mix(tarmac,vec3f(.936,.895,.747),1.-smoothstep(-aa,aa,stroke));
  s.albedo=mix(s.albedo,vec3f(.959,.342,.019),1.-smoothstep(-aa,aa,warning));
  s.emission=vec3f(.316,.752,.884)*2.54*(1.-smoothstep(.45,.45+aa,abs(r-38.)));
  s.roughness=.723;s.metallic=.128;
 }
 if(materialVariant()==2016u){s.emission=vec3f(0.);}
 if(code==3.){
  let groove=abs(fract(uv.x*16.)-.5);
  let depth=smoothstep(.15,.35,groove)*(1.-smoothstep(.014,.053,uvWidth.x));
  s.albedo*=.89-.29*depth;
  s.metallic=.48;
 }
 if(code==6.){
  let face=select(vec2f(dot(f.world.xz,vec2f(s.normal.z,-s.normal.x)),f.world.y),f.world.xz,abs(s.normal.y)>.7);
  let cut=abs(fract(face*.143)-.5);
  let panel=1.-smoothstep(.451,.492,max(cut.x,cut.y));
  s.albedo*=.73+.129*fleck+.24*panel;
  s.metallic=.128;
  s.roughness=.766;
 }
 if(code==5.){
  var gain=3.84;
  if(materialVariant()==2013u){
   let strobe=pow(.5+.5*cos(time*5.72),23.);
   gain=2.46+6.88*strobe;
  }
  if(materialVariant()==2016u){
   let pulse=.5+.5*cos(time*4.17+dot(f.world.xz,vec2f(.01,.03)));
   gain=1.19+3.62*pulse+6.37*f.material.z;
  }
  s.emission=f.color.rgb*gain;
 }
 if(code==7.||code==4.){
  s.albedo*=.59;
  s.metallic=.682;s.roughness=.081;
  s.coat=.89;s.coatRoughness=.112;
  if(code==4.){s.emission=vec3f(.16,.083,.044);}
 }
 return s;
}
`;
