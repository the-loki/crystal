export const solarSurfaceWGSL = /* wgsl */ `
if(materialVariant()==1400u || materialVariant()==1404u){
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
 if(code==4.){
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
   s.emission=f.color.rgb*(3.2+f.material.z);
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
   let divider=1.-smoothstep(.002,.012,.5-max(seam.x,seam.y));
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
}
`;
