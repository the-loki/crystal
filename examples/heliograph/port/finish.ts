import { apron } from "./apron.ts";
import { cladding } from "./cladding.ts";

const runway = /* wgsl */ `
   if(kind==1603u){
    let a=abs(q.x);
    let qz=-q.y;
    let strip=vec2f(a/2.91,qz/5.28);
    let slab=abs(fract(strip)-.5);
    let pitch=max(slab.x,slab.y);
    let aa=clamp(pixel*.61,.006,.265);
    let joint=(1.-smoothstep(.0,.005+aa*.24,.5-pitch))*(1.-smoothstep(.04,.18,pixel));
    let dark=smoothstep(9.277,9.319,a);
    let body=mix(vec3f(.177,.196,.198),vec3f(.037,.051,.062),dark);
    let broken=1.-smoothstep(.184,.247,abs(fract(qz/8.2)-.5));
    let center=(1.-smoothstep(.123-aa,.167+aa,a))*broken;
    let boundary=1.-smoothstep(.072-aa,.122+aa,abs(a-8.835));
    let arrow=abs(fract((qz+a*.542)/6.42)-.5);
    let heads=(1.-smoothstep(.091-aa*.13,.113+aa*.13,arrow))*(1.-smoothstep(2.41,2.49,a));
    let entry=smoothstep(118.,120.,qz)*(1.-smoothstep(142.,144.,qz));
    let threshold=(1.-smoothstep(.317,.343,abs(fract(a/1.47)-.5)))*smoothstep(166.1,166.23,qz)*(1.-smoothstep(181.43,181.59,qz))*(1.-smoothstep(8.56,8.77,a));
    let code=max(max(mix(center,heads,entry),threshold),boundary);
    let tread=noise(vec2f(a*4.6,qz*.67));
    let rubber=1.-smoothstep(.11,.784,abs(abs(a-2.67)-.42)+.249*tread);
    let stainLine=1.-smoothstep(.051,.218,abs(abs(a-1.263)-.21));
    let dirt=saturate(.265+.296*grain+.349*stain+.2*grit);
    let paint=mix(vec3f(.907,.796,.592),vec3f(.983,.219,.044),max(entry,boundary));
    let color=mix(body,paint,code*dirt);
    let grate=smoothstep(9.93,10.01,a)*(1.-smoothstep(10.6,10.68,a));
    let perforation=.45+.21*cos(qz*38.183)*(1.-smoothstep(.021,.101,pixel));
    s.albedo=color*(.803+.068*tread+.13*grit+.13*hash(floor(strip))-.206*rubber-.25*stainLine-.45*joint)*(1.-grate*perforation);
    s.occlusion=.96-.36*joint;
    s.roughness=.838+.123*tread-.139*rubber;
    s.metallic=.017; s.normal=unit(s.normal+.071*vec3f(grain-.5,.0,grit-.5));
   }
`;

const turntable = /* wgsl */ `
   if(kind==1602u){
    let r=length(q);
    let a=atan2(q.x,q.y+.00001);
    let arc=a*.159154943;
    let gap=.003+.55*pixel;
    let plate=step(3.58,r)+step(4.18,r)+step(6.61,r)+step(7.06,r)+step(8.63,r);
    let angle=arc*select(16.,32.,r>6.61);
    let cell=vec2f(floor(angle),plate);
    let mask=select(abs(fract(q/1.17+.5)-.5),vec2f(abs(fract(angle)-.5),.0),r>3.58);
    let edge=max(mask.x,mask.y);
    let seam=1.-smoothstep(.003,.009+gap,abs(.5-edge));
    let lip=(1.-smoothstep(.009,.023+gap,abs(.5-edge)))-seam;
    let mat=hash(select(floor(q/1.17+.5),cell,r>3.58));
    let vent=abs(fract(angle*5.)-.5);
    let trough=(1.-smoothstep(.041,.068+pixel,abs(r-4.548)))*smoothstep(.07,.1,vent);
    let ring=1.-smoothstep(.007,.026+gap,min(abs(r-5.933),abs(r-4.767)));
    let studs=abs(fract(angle*3.)-.5);
    let heads=length(vec2f(studs*.618,abs(r-6.092)));
    let bolt=1.-smoothstep(.036,.044+pixel,heads);
    let dimple=1.-smoothstep(.014,.019+pixel,heads);
    let groove=1.-smoothstep(.032,.056+gap,abs(abs(q.x)-1.238));
    let skidLength=1.-smoothstep(2.04,2.317,abs(q.y-.13));
    let rail=groove*skidLength;
    let haze=noise(q*3.29+.37*stain);
    let steelMark=pow(.5+.5*cos(r*59.+.45*grain),7.)*detail;
    let radialMark=sin(635.*a+11.*stain)*.012*detail;
    let polished=.32*(1.-smoothstep(.41,1.17,abs(r-4.98)))*steelMark;
    let burn=1.-smoothstep(.37,1.59,length((abs(q)-vec2f(1.62,3.81))*vec2f(1.,.76))+.327*(haze-.5));
    let ready=1.-smoothstep(.014,.036+gap,min(abs(r-3.237),abs(r-2.98)));
    let line=abs(abs(q.x)-1.238);
    let guide=(1.-smoothstep(.026,.041+gap,abs(line-.269)))*skidLength;
    let near=1.-smoothstep(.041,.157,pixel);
    let scratches=(.57*seam+.52*trough+.64*ring+.69*dimple-.36*lip-.28*bolt)*near;
    let pigment=saturate((.49+.62*grain)*(guide+ready));
    s.albedo=mix(s.albedo,vec3f(.85,.431,.048),pigment);
    s.albedo*=max(.172,.837+.226*mat+.108*haze+radialMark-.283*burn-.284*rail+.172*polished-scratches);
    s.metallic=select(.094,.563,layer==8u);
    s.roughness=.426+.12*stain-.099*grain+.19*seam*near-.117*polished+.098*burn;
    s.occlusion=.96-.493*max(seam,trough)*near;
    s.normal=unit(s.normal+vec3f(grain-.5,.0,haze-.5)*.057*detail);
   }
`;
export const portSurfaceWGSL = /* wgsl */ `
{
 let kind=materialVariant();
 if(kind>=1600u&&kind<1700u){
   let layer=u32(.5+10.*f.color.a);
   let q=f.world.xz-vec2f(2048.,8480.);
   let pixel=max(length(worldDx),length(worldDy));
   let detail=1.-smoothstep(.009,.041,pixel);
   let grain=mix(.5,noise(q*47.),detail);
   let grit=noise(q*2.3);
   let stain=noise(q*.51);
   let shade=.735+.19*grain+.214*grit+.13*stain;
   s.albedo*=shade;
   s.roughness=.483-.112*grain;
   s.occlusion=.97;
   s.emission=vec3f(0.);
   if(layer==8u){
     s.metallic=.568;
     s.roughness=.32+.119*stain;
   }
   if(layer==6u){
     s.roughness=.779;
     let panel=q/4.6;
     let seam=abs(fract(panel)-.5);
     let split=smoothstep(.494,.499,max(seam.x,seam.y));
     s.albedo*=.714+.206*hash(floor(panel))-.432*split;
   }
   ${apron}
   ${runway}
   ${cladding}
   ${turntable}
   if(layer==3u){s.roughness=.842; s.albedo=f.color.rgb; s.metallic=.03;}
   if(layer==1u){s.emission=vec3f(1.,.038,.003)*(.471+6.8*pow(.5+.5*cos(time*4.15),15.));}
   if(layer==5u){s.emission=s.albedo*3.11;}
   if(layer==2u){
    let spin=.74+.236*cos(atan2(q.y,q.x)*6.+time*6.);
    s.emission=mix(vec3f(1.,.378,.024)*2.11,s.albedo*(5.47*spin),saturate(f.material.z));
    if(q.y < -11.){
     let lead=pow(.5+.5*cos(q.y*.14151+time*6.1),4.);
     s.emission=s.albedo*(1.3+5.4*lead);
    }
   }
   return s;
 }
}
`;
