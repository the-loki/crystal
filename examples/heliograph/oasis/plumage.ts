export const plumage = /* wgsl */ `
 if(kind==2510u){
   let facing=unit(frame.eye.xyz-f.world);
   let n=select(s.normal,-s.normal,dot(s.normal,facing)<0.);
   let close=1.-smoothstep(.011,.126,max(uvWidth.x,uvWidth.y));
   let wing=f.material.x>.5;
   let cover=worldNoise(uv*vec2f(14.1,3.3));
   let shaft=pow(saturate(1.-abs(uv.x-.5)*2.),13.);
   let barb=sin(uv.y*238.+33.*abs(uv.x-.5)+8.23*cover);
   let feather=worldNoise(uv*vec2f(81.,32.)+.521*cover);
   let pink=smoothstep(.245,.836,base.r);
   let texture=.089*(cover-.56)+.197*(feather-.5)+select(.013,.093,wing)*shaft+select(.012,.046,wing)*barb;
   let vane=base*(.968+close*texture);
   let rim=saturate(1.-dot(n,facing));
   let scatter=saturate(-dot(n,frame.sun.xyz));
   s.normal=n;
   s.albedo=vane;
   s.emission=vane*frame.radiance.rgb*(.067*scatter+.031*rim*rim)*pink;
   s.metallic=0.;
   s.occlusion=.92;
   s.roughness=.61+.142*cover;
   return s;
 }
 if(kind==2512u){
   let power=f.color.r;
   let seed=f.color.g;
   let age=f.color.a;
   let chop=worldNoise(uv*vec2f(5.7,9.2)+seed*94.);
   let drops=worldNoise(uv*vec2f(29.,16.)+seed*4.7+chop*.91);
   let r=length(uv);
   var density=0.;
   if(f.color.b>.5){
      let arc=.38+.32*uv.y;
      let pin=1.-smoothstep(.012,.79,abs(uv.x)-arc+.16*chop);
      let thin=smoothstep(.439,.893,drops+.349*(chop-age));
      density=(1.-smoothstep(.49,.999,r))*pin*(.26*chop+.78*thin);
   }else{
      let front=r+.21*(chop-.5);
      let ring=1.-smoothstep(.019,.243-.098*age,abs(front-.671));
      let core=(1.-smoothstep(.168,.697,r))*(1.-age);
      density=.81*ring*(.67*chop+.31*drops)+.82*core*smoothstep(.31,.836,drops);
   }
   s.opacity=power*density;
   if(s.opacity<.01){discard;}
   let spray=vec3f(.864,.913,.861);
   s.normal=vec3f(0.,1.,0.);
   s.albedo=spray;
   s.emission=spray*frame.radiance.rgb*(.046+.189*smoothstep(.61,.916,drops));
   s.occlusion=1.;
   s.metallic=0.;
   s.roughness=.69;
   return s;
 }
 if(kind==2511u){
   let q=(uv-.5)*vec2f(4.8,-4.8);
   let h=f.material.z;
   let run=f.material.y;
   let phase=f.material.x;
   let axis=f.color.gb*2.-1.;
   let slide=frame.sun.xz*h/max(.36,frame.sun.y);
   let a=q+slide;
   let parallel=dot(a,axis);
   let side=dot(a,vec2f(axis.y,-axis.x));
   let footprint=length(vec2f(side,parallel*.524));
   let shadow=(1.-smoothstep(.089,.231+h*.151,footprint))*smoothstep(.021,1.44,frame.radiance.g)*(1.-smoothstep(1.58,2.36,length(q)));
   let pulse=fract(phase+time*.716);
   let rake=worldNoise(q*vec2f(8.8,11.2)+phase*.74);
   let rough=.006+.014*rake;
   let g=q+axis*.391*run;
   let radius=length(g)+.026*(rake-.5);
   let height=max(.0,1.-smoothstep(.46,1.11,h));
   let ring=abs(fract(radius*3.1-pulse)-.5);
   let near=1.-smoothstep(.037,.164,max(length(worldDx),length(worldDy)));
   let wave=1.-smoothstep(.011,.046+rough,ring);
   let wake=(.49+.39*run)*wave*height*near*(1.-smoothstep(.14,.73+run,radius));
   let foam=run*height*(1.-smoothstep(.036,.414,radius))*smoothstep(.284,.936,rake);
   let opacity=f.color.r*max(.464*shadow,.51*wake+.68*foam);
   if(opacity<.008){discard;}
   let water=mix(vec3f(.667,.719,.644),vec3f(.001),saturate(.94*shadow));
   s.opacity=opacity;
   s.albedo=water;
   s.emission=vec3f(0.);
   s.occlusion=1.;
   s.metallic=0.;
   s.roughness=1.;
   return s;
 }
`;
