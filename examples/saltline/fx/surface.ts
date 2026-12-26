export const speedSurfaceWGSL = /*wgsl*/ `
if(materialVariant()>=30u&&materialVariant()<=38u){
 let kind=materialVariant();
 let weight=f.material.z;
 let q=uv*2.-1.;
 let tint=f.color.rgb;
 var alpha=0.;
 var light=vec3f(0.);
 s.albedo=vec3f(0.);
 s.roughness=1.;
 s.occlusion=0.;
 switch kind{
   case 30u:{
     let v=uv.y;
     let angle=uv.x*6.28318;
     let facing=saturate(abs(dot(unit(frame.eye.xyz-f.world),s.normal))*1.18);
     let fizzle=noise(vec2f(cos(angle)*3.66+sin(angle)*1.35,v*4.45-time*10.));
     let grain=noise(vec2f(sin(angle)*8.12,v*13.-time*29.+fizzle));
     let plume=noise(vec2f(sin(angle)*6.+cos(angle)*6.3,v*1.45-time*3.61));
     let spike=.192*fizzle+.149*grain+.46*plume;
     let diamond=pow(saturate(.5+.5*cos(v*25.-time*14.+spike*2.)),2.);
     let hot=1.-smoothstep(.043,.314,v+.264*spike);
     if(uv.x>1.5){
       light=mix(vec3f(.009,.396,3.26),vec3f(.789,1.749,4.125),hot);
       light+=vec3f(.13,.64,1.277)*diamond;
       alpha=facing*(1.-smoothstep(.096,.736,v-.266*spike))*(.38+spike*.769);
     }else{
       light=mix(vec3f(.013,.131,1.63),vec3f(.614,.019,1.342),smoothstep(.11,.764,v-spike*.27));
       let tongues=1.-smoothstep(.038,.457,v-spike*1.081);
       alpha=facing*tongues*(.064+grain*.383+.226*diamond);
     }
   }
   case 31u:{
     let channel=1.-smoothstep(.051,.099,abs(fract(uv.x*3.47-.225)-.5));
     let grip=noise(p*67.);
     alpha=(.71-.24*channel+.214*grip)*(1.-smoothstep(.85,1.,abs(q.x)));
     s.albedo=tint;
   }
   case 33u:{
     let low=noise(q*1.74+tint.xy*6.-time*.57);
     let high=noise(q*4.72+tint.yz*16.+time*1.07+low);
     let detail=noise(q*11.9+high*1.62-tint.z*8.-time*1.86);
     let rim=.39*low+.24*high+.136*detail;
     let blend=1.-smoothstep(.12,.94,length(q)+.314-rim);
     alpha=blend*(.059+.91*rim)*(1.-smoothstep(.719,1.,length(q)));
     light=mix(vec3f(.081,.092,.098),vec3f(.681,.673,.642),rim);
   }
   case 32u:{
     let base=1.-smoothstep(.61,.992,length(q));
     alpha=.162*exp(-dot(q,q)*3.69)*base*(.64+noise(p*38.)*.74);
     light=vec3f(.023,.131,1.447);
   }
   case 34u,35u,36u:{
     let width=exp(-q.x*q.x*6.);
     let fade=1.-smoothstep(.05,1.,abs(q.y));
     alpha=width*fade;
     let core=pow(width*fade,3.);
     light=tint*2.493+vec3f(.354,.472,.416)*core;
     if(kind==35u){
       light=tint*vec3f(3.15,2.031,.353)+vec3f(1.93,.994,.121)*core;
       alpha*=1.-smoothstep(.526,.988,abs(q.x));
     }
     if(kind==36u){
       let blade=abs(q.x-.259*q.y)+.416*abs(q.y);
       alpha=(1.-smoothstep(.351,.595,blade))*(1.-smoothstep(.821,.997,abs(q.y)));
     }

   }
   case 37u:{
     s.albedo=tint;
     s.occlusion=1.;
     s.roughness=.456;
     light=tint*.41;
     alpha=1.;
   }
   case 38u:{
     let r=length(q);
     let theta=atan2(q.y,q.x);
     let radial=r+.025*noise(q*4.1);
     let pulse=smoothstep(.706,.884,radial)*(1.-smoothstep(.891,.917,radial));
     let band=1.-smoothstep(.008,.043,abs(radial-.885));
     let arc=1.-smoothstep(.002,.009,abs(r-.944));
     let gaps=noise(q*8.84+time*4.);
     let lines=pow(saturate(.54+.46*cos(theta*64.+gaps*3.7)),6.);
     let mask=smoothstep(.156,.689,abs(q.x))*smoothstep(-.428,-.121,q.y);
     light=tint*(1.07+lines+band*.882);
     alpha=mask*(pulse*(.098+.548*lines)+.673*band+.32*arc)*smoothstep(.46,.735,gaps);
   }
   default:{}
 }
 s.opacity=saturate(alpha*weight);
 s.emission=light;
 return s;
}`;
