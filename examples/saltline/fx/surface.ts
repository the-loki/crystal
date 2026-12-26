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
     let phase=1.87*tint.x;
     let angle=uv.x*6.283185+phase;
     let facing=saturate(abs(dot(unit(frame.eye.xyz-f.world),s.normal))*1.47);
     let radial=vec2f(cos(angle),sin(angle));
     let advection=vec2f(dot(radial,vec2f(4.31,1.162)),v*3.68-time*8.8+phase);
     let billow=noise(advection);
     let grain=noise(vec2f(radial.y*9.64,v*14.5-time*32.61+billow));
     let braid=noise(vec2f(dot(radial,vec2f(4.34,5.1)),v*1.924-time*4.45+phase));
     let wake=.372*billow+.316*grain+.312*braid;
     let cells=cos(v*(22.+v*7.)-2.14+1.27*billow);
     let diamond=pow(saturate(.5+.5*cells),4.);
     let seed=1.-smoothstep(.068,.322,v+.083*grain);
     if(uv.x>1.5){
       let hot=vec3f(2.09,1.263,.746);
       let edge=mix(vec3f(.031,.722,2.691),vec3f(.077,.247,1.384),smoothstep(.35,.87,v));
       light=mix(edge,hot,seed)+vec3f(.396,.724,1.328)*diamond;
       let falloff=1.-smoothstep(.153,.873,v+.392*(wake-.5));
       alpha=(.18+.82*facing)*falloff*(.441+wake*.374+diamond*.325);
     }else{
       let tip=smoothstep(.223,.891,v-.492*(wake-.51));
       let hot=mix(vec3f(.041,.517,1.609),vec3f(.658,.089,1.263),tip);
       light=mix(hot,vec3f(1.491,.45,.178),seed*.637)+vec3f(.14,.341,.42)*diamond;
       let tongues=1.-smoothstep(.179,.832,v-(wake-.461)*1.237);
       let ridge=pow(saturate(.5+.5*cos(angle*7.+v*6.+billow*3.6)),2.);
       alpha=facing*tongues*(.069+grain*.231+.327*ridge);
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
     let axis=vec2f((abs(q.x)-.104)*4.63,q.y*2.19);
     let gleam=exp(-dot(axis,axis));
     alpha=(.057*exp(-dot(q,q)*4.11)+.068*gleam)*base*(.76+noise(p*38.)*.48);
     light=mix(vec3f(.031,.117,.82),vec3f(.175,.426,1.297),gleam);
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
       let shard=(1.-smoothstep(.351,.595,blade))*(1.-smoothstep(.821,.997,abs(q.y)));
       if(shard*weight<.36){discard;}
       light*=.74+.26*weight;
       alpha=1.;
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
