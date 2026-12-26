export const sealSurfaceWGSL = /* wgsl */ `
if(materialVariant()==850u){
 if(abs(f.world.x)>6.35){discard;}
 let opening=f.material.z;
 let code=round(f.color.a*10.);
 let stone=vec2f(f.world.x+f.world.z*.39,f.world.y-f.world.z*.98);
 let wear=noise(stone*7.1);
 let pits=noise(stone*77.+wear*.58);
 let close=1.-smoothstep(3.,11.,length(f.world-frame.eye.xyz));
 let grain=(pits-.5)*close;
 let stain=smoothstep(.576,.883,wear*.68+grain*.33+.172);
 s.albedo=mix(s.albedo*(.697+.472*wear+.53*grain),vec3f(.023,.153,.112),stain*.721);
 s.normal=unit(s.normal+vec3f(grain,.63*grain,-.79*grain)*.276);
 s.metallic=.784-.272*stain;
 s.roughness=.212+.24*wear+.119*grain;
 s.coat=.421;s.coatRoughness=.161;
 s.occlusion=.966;
 s.emission=vec3f(0.);
 if(code<=7.){
  let strength=select(1.68,3.63,code==6.);
  let pulse=.933+.077*sin(time*2.49+abs(f.world.x)*2.37);
  s.emission=f.color.rgb*strength*(pulse+.35*sin(opening*3.141593))*(.784+.239*wear+.17*grain);
  s.metallic=.22;
 }
}else if(materialVariant()==851u){
 let t=f.material.z;
 let x=abs(f.world.x);
 let wave=sin(time*2.45-x*3.61);
 let edge=smoothstep(.04,.82,t)*6.38;
 let seam=(1.-smoothstep(0.,.41,abs(x-edge)))*smoothstep(.015,.21,t);
 let fade=smoothstep(edge-.45,edge+.019,x)*(1.-smoothstep(.86,.995,t));
 let glow=vec3f(2.99,.916,.119);
 s.albedo=vec3f(0.);
 s.occlusion=.01;
 if(f.color.a<.75){
   let d=abs(uv.y-.5);
   let band=1.-smoothstep(.009,.036,abs(d-.377));
   let cuts=1.-smoothstep(.027,.109,abs(d-.263-abs(fract(x*1.9)-.5)*.21));
   let motion=abs(fract(uv.y*3.+x*1.27-t*3.4)-.5);
   let guide=(1.-smoothstep(.052,.178,motion))*(1.-smoothstep(.294,1.62,x))*sin(3.141593*t);
   s.emission=glow;
   s.opacity=fade*(.179*exp(-d*6.)+.28*band+.124*cuts+.182*seam)+guide*.458;
 }else{
   let y=uv.y;
   let thread=abs(y-.169-.051*wave-.043*sin(x*1.64-time*1.1));
   let thin=1.-smoothstep(.002,.017,thread);
   let fine=1.-smoothstep(.002,.009,abs(thread-.038));
   let line=noise(vec2f(x*22.,y*6.-time*.9));
   let mist=pow(1.-y,2.)*(.017+.127*line);
   let q=vec2f(x,f.world.y-1.53);
   let aura=.173*exp(-dot(q,q)*4.)*(1.-smoothstep(.022,.28,t));
   let surge=exp(-abs(length(q)-.72-t*1.64)*27.)*sin(3.141593*min(1.,t*2.8));
   s.opacity=((thin*.233+fine*.109+mist+.254*seam*(1.-y))*fade)+aura+.153*surge;
   s.emission=glow;
 }
}else if(materialVariant()==852u){
 let q=abs(uv*2.-1.);
 let r=dot(q,q);
 let leaf=1.-smoothstep(.311,.491,q.x+q.y*.52);
 let halo=.327*exp(-r*4.54);
 s.albedo=vec3f(0.);
 s.occlusion=0.;
 s.emission=vec3f(4.12,1.801,.307)+vec3f(1.88,1.77,.63)*leaf;
 s.opacity=(leaf+halo)*f.material.z;
}
`;
