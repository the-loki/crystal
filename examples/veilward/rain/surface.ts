export const rainSurfaceWGSL = /* wgsl */ `
if(materialVariant()==800u){
 let mode=round(f.color.a*10.);
 let gain=f.color.r;
 let phase=f.color.g;
 let seed=f.color.b;
 s.albedo=vec3f(0.);s.metallic=0.;s.roughness=.764;s.occlusion=0.;
 if(mode==1.){
   let taper=1.-smoothstep(.13,1.,abs(uv.x));
   let trail=(1.-smoothstep(-.81,1.,uv.y))*smoothstep(-1.,-.72,uv.y);
   s.opacity=taper*trail*gain*.653;
   s.emission=vec3f(.543,.746,.871)*(.763+.641*seed);
 }else if(mode<=3.){
   let d=length(uv);
   let shimmer=.66+.316*sin(uv.x*4.53+uv.y*1.44+seed*10.);
   let wave=1.-smoothstep(.026,.143,abs(d-.813));
   let second=1.-smoothstep(.018,.128,abs(d-.537));
   let ring=wave+second*smoothstep(.187,.557,phase)*.428;
   let inner=(1.-smoothstep(.02,.37,d))*(1.-smoothstep(.026,.29,phase));
   s.opacity=(inner+ring*shimmer)*(1.-phase)*gain*select(.61,.41,mode==3.);
   s.emission=vec3f(.485,.709,.734)*(.79+inner*.47);
   s.normal=unit(vec3f(uv.x*.482,1.,-uv.y*.482));
   s.roughness=.061;s.coat=.83;s.coatRoughness=.085;
 }else if(mode==4.){
   s.opacity=(1.-smoothstep(.017,1.,dot(uv,uv)))*gain*.931;
   s.emission=vec3f(.731,1.196,1.311);
 }else if(mode==5.){
   let vapor=noise(uv*4.+vec2f(seed*13.4,phase*1.91));
   let w=dot(uv,uv);
   s.opacity=(1.-smoothstep(.008,.971,w))*(1.-phase)*vapor*gain*.336;
   s.emission=vec3f(.406,.622,.643);
 }else if(mode==6.){
   let d=dot(uv,uv);
   let spark=1.-smoothstep(.0004,.0291,d);
   s.emission=mix(vec3f(1.77,1.18,.126),vec3f(.573,1.93,.653),seed*.63)*(1.+1.681*spark);
   s.opacity=(spark*.827+.213*exp(-d*5.71))*gain;
 }else if(mode==8.){
   let r=length(uv);
   let fleck=noise(uv*11.4+vec2f(seed,phase*2.36));
   let wave=exp2(-548.*pow(abs(r-.87+.063*fleck),2.));
   let echo=exp2(-1134.*pow(abs(r-.62-.14*phase),2.));
   let head=wave+echo*.54;
   s.opacity=head*gain*(1.-phase)*(.079+.653*fleck);
   s.emission=vec3f(.364,.543,.659)*(.53+fleck*.89);
   s.normal=unit(vec3f(uv.x*.29,1.,-uv.y*.29));
   s.roughness=.092;s.coat=.89;s.coatRoughness=.089;
 }else if(mode==7.){
   let core=1.-smoothstep(.043,.274,abs(uv.x));
   s.emission=vec3f(2.11,3.17,5.741)*(1.+core*1.732);
   s.opacity=(core*.762+.266*exp(-uv.x*uv.x*5.819))*gain;
 }
}
`;
