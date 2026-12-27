import { apron } from "./apron.ts";
import { cladding } from "./cladding.ts";

const runway = /* wgsl */ `
   if(kind==1603u){
    let a=abs(q.x);
    let qz=-q.y;
    let footprint=sqrt(worldDx.xz*worldDx.xz+worldDy.xz*worldDy.xz);
    let aa=clamp(.55*footprint,vec2f(.003),vec2f(.312,.764));
    let road=1.-smoothstep(.48,1.047,footprint.y);
    let scale=vec2f(2.953,5.541);
    let strip=vec2f(q.x,qz)/scale+vec2f(.5,0.);
    let pitch=(.5-abs(fract(strip)-.5))*scale;
    let joints=(1.-smoothstep(vec2f(.004),.023+aa,pitch))*.022/(.022+aa);
    let groove=max(joints.x,joints.y);
    let dark=smoothstep(9.261-aa.x,9.312+aa.x,a);
    let body=mix(vec3f(.165,.18,.187),vec3f(.031,.046,.053),dark);
    let broken=1.-smoothstep(1.739-aa.y,1.887+aa.y,abs(fract(qz/8.2)-.5)*8.2);
    let center=(1.-smoothstep(.155-aa.x,.198+aa.x,a))*broken*(1.-smoothstep(160.4,161.1,qz));
    let boundary=1.-smoothstep(.083-aa.x,.122+aa.x,abs(a-8.835));
    let stripe=abs(fract((qz-118.+a*.542)/8.)-.5)*8.;
    let arrow=(1.-smoothstep(.583-aa.y,.672+aa.y,stripe))*(1.-smoothstep(2.517-aa.x,2.569+aa.x,a));
    let entry=smoothstep(117.,118.,qz)*(1.-smoothstep(140.,141.,qz));
    let cross=1.-smoothstep(.171-aa.y,.232+aa.y,abs(qz-163.849));
    let heads=(1.-smoothstep(.451-aa.x,.487+aa.x,abs(fract(a/1.47)-.5)*1.47));
    let threshold=heads*smoothstep(166.1-aa.y,166.23+aa.y,qz)*(1.-smoothstep(181.43-aa.y,181.59+aa.y,qz));
    let datum=1.-smoothstep(.382-aa.x,.438+aa.x,abs(a-5.669));
    let bar=1.-smoothstep(3.246-aa.y,3.33+aa.y,abs(qz-91.2));
    let range=1.-smoothstep(3.27-aa.y,3.41+aa.y,abs(qz-48.8));
    let shoulders=datum*max(bar,range);
    let code=max(max(mix(center,arrow,entry),boundary),max(shoulders,max(cross,threshold)*(1.-dark)));
    let oxidation=mix(.5,noise(vec2f(q.x*1.54,qz*.106)),road);
    let surge=noise(vec2f(q.x*7.931,qz*.127))*(1.-smoothstep(.034,.12,footprint.x));
    let paintChip=mix(.5,noise(vec2f(q.x*23.37,qz*7.338)),1.-smoothstep(.036,.114,pixel));
    let gritMark=.229*grain+.291*grit+.48*paintChip;
    let smear=1.-smoothstep(.135,.719,abs(a-2.866)+.184*stain);
    let skids=1.-smoothstep(.05,.261,abs(a-1.239)+.062*oxidation);
    let drag=saturate((.36*smear+.68*skids+.19*(1.-smoothstep(.027,.381,a)))*(.284+.376*oxidation+.485*surge));
    let weather=smoothstep(.217,.68,.46*gritMark+.391*stain+.149*oxidation);
    let paint=mix(vec3f(.907,.859,.726),vec3f(.962,.271,.041),max(entry*arrow,boundary));
    let fade=saturate(.339+.418*weather+.242*paintChip);
    let grout=smoothstep(9.906-aa.x,9.976+aa.x,a)*(1.-smoothstep(10.6-aa.x,10.68+aa.x,a));
    let slats=.46+.242*cos(qz*38.183)*(1.-smoothstep(.026,.097,footprint.y));
    let chips=1.-smoothstep(.022,.061+aa.x,abs(a-7.939));
    let signs=chips*(1.-smoothstep(2.034-aa.y,2.19+aa.y,abs(fract(qz/6.213)-.5)*6.213));
    let paintMask=max(code*fade,signs*.626);
    let shoulder=1.-smoothstep(.287,.308+aa.x,abs(a-10.646));
    let dirt=saturate(.062+.316*gritMark+.318*stain+.295*oxidation);
    let tone=.614+.401*dirt+.141*hash(floor(strip));
    let joint=groove*(.673+.327*grit);
    let asphalt=mix(body,vec3f(.236,.219,.186),.48*weather*(1.-dark));
    let worn=mix(asphalt,paint,paintMask);
    s.albedo=worn*(tone-.389*drag-.295*joint)*(1.-grout*slats);
    s.albedo+=vec3f(.189,.151,.096)*smoothstep(.53,.731,dirt)*(.51*dark+.174);
    s.occlusion=.968-.42*joint-.237*grout;
    s.roughness=.774+.122*gritMark-.145*drag-.106*paintMask;
    s.metallic=.018+.314*grout+.318*shoulder;
    s.normal=unit(s.normal+.064*vec3f(grain-.5,.0,paintChip-.5));
   }
`;

const turntable = /* wgsl */ `
   if(kind==1602u){
    let r=length(q);
    let a=atan2(q.x,q.y+.00001);
    let arc=a*.159154943;
    let gap=.003+min(.09,.55*pixel);
    let plate=step(3.58,r)+step(4.18,r)+step(6.61,r)+step(7.06,r)+step(8.63,r);
    let angle=arc*select(16.,32.,r>6.61);
    let cell=vec2f(floor(angle),plate);
    let mask=select(abs(fract(q/1.17+.5)-.5),vec2f(abs(fract(angle)-.5),.0),r>3.58);
    let edge=max(mask.x,mask.y);
    let span=select(1.17,r*select(.3927,.19635,r>6.61),r>3.58);
    let joint=(.5-edge)*span;
    let seam=(1.-smoothstep(.002,.013+gap,joint))*.018/(.018+.4*gap);
    let lip=1.-smoothstep(.003,.014+gap,abs(joint-.022));
    let mat=hash(select(floor(q/1.17+.5),cell,r>3.58));
    let vent=abs(fract(angle*5.)-.5);
    let trough=(1.-smoothstep(.041,.068+pixel,abs(r-4.548)))*smoothstep(.07,.1,vent);
    let ring=1.-smoothstep(.007,.026+gap,min(abs(r-5.933),abs(r-4.767)));
    let studs=abs(fract(angle*3.)-.5);
    let studs2=abs(fract(angle*2.)-.5);
    let hub=abs(fract(q/1.17+.5)-.5);
    let inner=length((hub-.441)*1.17);
    let outer=length(vec2f(studs2*.77,abs(abs(r-7.855)-.654)));
    let heads=select(inner,min(outer,length(vec2f(studs*.784,r-6.092))),r>3.58);
    let bolt=1.-smoothstep(.036,.044+pixel,heads);
    let dimple=1.-smoothstep(.014,.019+pixel,heads);
    let groove=1.-smoothstep(.032,.056+gap,abs(abs(q.x)-1.238));
    let skidLength=1.-smoothstep(2.04,2.317,abs(q.y-.13));
    let rail=groove*skidLength;
    let haze=noise(q*3.29+.37*stain);
    let steelMark=pow(.5+.5*cos(r*59.+.45*grain),7.)*detail;
    let radialMark=sin(635.*a+11.*stain)*.012*detail;
    let polished=.32*(1.-smoothstep(.41,1.17,abs(r-4.98)))*steelMark;
    let soot=length((vec2f(abs(q.x),q.y)-vec2f(1.62,3.81))*vec2f(1.,.625));
    let burn=1.-smoothstep(.148,1.76,soot+.472*(haze-.5)+.194*(grain-.5));
    let scraped=noise(q*vec2f(21.62,.822));
    let streak=noise(q*vec2f(1.197,14.36));
    let wear=(.43*streak+.32*grain+.25*grit)*detail;
    let rub=smoothstep(.47,.79,wear+.27*burn+.28*lip);
    let smeared=(1.-smoothstep(.066,.57,abs(abs(q.x)-1.232)))*skidLength;
    let heat=vec3f(.053,.034,.021)*smoothstep(.07,.58,burn);
    let fastener=1.-smoothstep(.038,.063+gap,heads);
    let seat=1.-smoothstep(.02,.036+gap,abs(r-8.385));
    let scales=(1.-smoothstep(.032,.058+gap,abs(r-7.334)))*smoothstep(.231,.27,fract(64.*arc));
    let caution=(1.-smoothstep(.04,.082+gap,abs(r-9.826)))*smoothstep(.37,.428,fract(128.*arc+.82*r));
    let wet=saturate(.58*burn+.85*rail+.28*smeared*(scraped-.25));
    let ready=1.-smoothstep(.014,.036+gap,min(abs(r-3.237),abs(r-2.98)));
    let line=abs(abs(q.x)-1.238);
    let guide=(1.-smoothstep(.026,.041+gap,abs(line-.269)))*skidLength;
    let near=1.-smoothstep(.041,.157,pixel);
    let scratches=(.68*seam+.52*trough+.64*ring+.72*dimple-.18*lip-.88*bolt+.77*fastener+.63*seat+.53*scales)*near;
    let pigment=saturate((.491+.342*grain+.513*grit)*(guide+ready+caution*near));
    s.albedo=mix(s.albedo,vec3f(.85,.431,.048),pigment);
    s.albedo=mix(s.albedo,vec3f(.28,.278,.255),rub*.451);
    s.albedo*=max(.123,.691+.342*mat+.136*haze+radialMark-.612*burn-.47*rail+.212*polished-scratches-.297*smeared*scraped);
    s.albedo+=heat;
    s.metallic=select(.094,.563,layer==8u);
    s.roughness=clamp(.425+.121*grit-.093*grain+.19*seam*near-.117*polished+.14*burn-.17*wet-.118*rub,.239,.81);
    s.occlusion=.962-.524*max(max(seam,trough),fastener*.8)*near;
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
   let grit=mix(.5,noise(q*2.3),1.-smoothstep(.161,.453,pixel));
   let stain=mix(.5,noise(q*.51),1.-smoothstep(.697,1.992,pixel));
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
    s.emission=mix(vec3f(1.,.378,.024)*2.11,s.albedo*(5.47*spin),saturate(f.parameter));
    if(q.y < -11.){
     let lead=pow(.5+.5*cos(q.y*.14151+time*6.1),4.);
     s.emission=s.albedo*(1.3+5.4*lead);
    }
   }
   return s;
 }
}
`;
