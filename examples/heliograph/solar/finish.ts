export const solarSurfaceWGSL = /* wgsl */ `
if(materialVariant()==1400u){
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
}
`;
