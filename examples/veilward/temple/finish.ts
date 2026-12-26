export const templeSurfaceWGSL = /* wgsl */ `
if(materialVariant()>=700u && materialVariant()<750u){
 let kind=materialVariant();
 let grain=noise(p*3.44);
 let age=noise(p*.89+grain*.4);
 let up=saturate(s.normal.y);
 let damp=smoothstep(.31,.616,age*.82+grain*.27);
 let near=1.-smoothstep(3.,32.,length(f.world-frame.eye.xyz));
 if(kind<=702u || kind==708u || kind==709u){
   let a=vec2f(p.x,f.world.y)+vec2f(f.world.z*.817,.091*p.x);
   let drip=noise(a*vec2f(3.6,.27));
   let worn=noise(p*39.7+grain);
   let wet=min(1.,damp*.67+up*.231+drip*.28);
   var tone=vec3f(.75,.946,1.);
   if(kind==702u){tone=vec3f(.311,.56,.69);}
   if(kind==701u){tone=vec3f(.769,1.17,1.376);}
   if(kind==708u){
    let split=abs(noise(p*2.116+vec2f(age,grain)*.46+worn*.057)-.525);
    let crack=(1.-smoothstep(.003,.022,split))*smoothstep(.396,.758,age);
    s.albedo=mix(s.albedo,f.color.rgb*.119,.582);
    s.albedo*=vec3f(.724,.927,1.)*(1.-.896*crack);
   }
   if(kind==709u){
    let streak=noise(p*vec2f(1.19,51.)+grain*1.1);
    let fissure=abs(noise(p*vec2f(.51,11.)+streak*.12)-.43);
    let seam=1.-smoothstep(.002,.061,fissure);
    s.albedo=f.color.rgb*(.51+.64*streak+.19*age-.33*seam);
    s.normal=unit(f.normal+vec3f(.024*(worn-.5),0.,.113*(streak-.5)-.073*seam));
    tone=vec3f(1.,.952,.931);
   }
   let moss=smoothstep(.58,.818,(grain*.48+worn*.33+age*.36)*(.762+.38*up));
   s.albedo=mix(s.albedo*tone,vec3f(.069,.118,.028)*(.47+worn),moss*.57);
   s.albedo*=.98-.38*wet;
   s.roughness=mix(.693,.142,wet)+moss*.14;
   s.coat=.46*wet;s.coatRoughness=.12+.18*(1.-wet);
   let stain=noise(p*142.);
   let small=vec3f(stain-.5,worn-.5,.5-stain);
   s.normal=unit(mix(s.normal,unit(f.normal),damp*up*.273)+small*.114*near);
   if(kind==700u || kind==708u || kind==709u){
    let puddle=noise(p*vec2f(.476,.718)+grain*.233);
    let pool=smoothstep(.597,.714,puddle+worn*.076)*smoothstep(.67,.961,up);
    let rim=1.-smoothstep(.004,.028,abs(puddle-.601));
    s.normal=unit(mix(s.normal,unit(f.normal)+small*.021,pool*.912));
    s.albedo*=1.-.382*pool+.063*rim;
    s.roughness=mix(s.roughness,.073,pool);
    s.metallic=.037+.215*pool;
    s.coat=.38+.572*pool;
    s.coatRoughness=.127-.083*pool;
   }
 }else if(kind==710u){
  let q=abs(uv.y-.5);
  let vein=1.-smoothstep(.008,.041,min(q,abs(fract(uv.x*7.+q*1.4)-.5)));
  let spot=noise(p*94.+uv*3.1);
  let rim=smoothstep(.29,.5,q+.13*spot);
  let stain=smoothstep(.48,.689,spot*.61+grain*.411+.147*uv.x);
  s.albedo*=vec3f(.681,.56,.448)*(.38+spot*.61+.31*vein-.211*rim);
  s.albedo=mix(s.albedo,vec3f(.057,.028,.012),.81*stain);
  s.normal=unit(s.normal+vec3f(spot-.5,0.,grain-.5)*.37);
  s.occlusion=.72-.29*q;
  s.metallic=.012;
  s.roughness=.394-.117*damp;
  s.coat=.24;
 }else if(kind==703u){
  s.emission=vec3f(0.);
  let code=round(f.color.a*10.);
  let weather=noise(uv*vec2f(61.,47.)+p*13.);
  let moss=smoothstep(.59,.87,grain*.31+age*.29+weather*.49);
  s.metallic=.85;s.roughness=.216+.203*weather-.084*damp;
  s.albedo*=.8+.34*weather;
  if(code>=8.){
    s.albedo=mix(s.albedo,vec3f(.023,.137,.117),moss*.81);
  }else if(code>=5.){
    s.metallic=.23;s.roughness=.22;
    let lit=select(2.31,4.68,code==6.);
    s.emission=f.color.rgb*lit*(.921+.083*sin(time*4.41+p.x*1.09));
    if(f.material.z>0.){
      let charge=saturate(f.material.z);
      let discharge=4.*charge*(1.-charge);
      let cold=select(vec3f(.16,.39,1.),vec3f(.38,.068,.74),code==6.);
      s.albedo=mix(s.albedo,s.albedo*cold,charge);
      s.emission=mix(s.emission,cold*.196,charge)+cold*discharge*1.74;
    }
    if(code==7. && f.color.r<.5){
      let litBay=noise(floor(f.world.xz*.186+f.world.y*.071));
      s.emission*=.137+.827*smoothstep(.313,.737,litBay);
    }
  }else if(code==4.){
    s.metallic=.05;s.roughness=.461-.26*damp;
    s.albedo*=.624+.416*weather;
  }else{
    let streak = noise(vec2f(p.x+p.y,.17*f.world.y)*18.+grain*.41);
    let worn = smoothstep(.49,.69,streak*.48+grain*.26+age*.18+weather*.17);
    s.albedo = mix(s.albedo,vec3f(.071,.042,.019)*(.47+streak),worn*.77);
    s.roughness=.31+.29*worn-.117*damp;s.metallic=.05;
    s.coat=.426*(1.-worn);s.coatRoughness=.133;
  }
  s.occlusion=.98;
 }else if(kind==704u){
  let ridge=sin(uv.x*94.248);
  let row=fract(uv.y*10.);
  let seam=smoothstep(.71,.98,row);
  s.normal=unit(s.normal+vec3f(ridge*.116,row*.096,ridge*.074));
  s.albedo*=.93+.243*ridge-.392*seam;
  s.roughness=.29+.073*age;
  s.metallic=.18;s.coat=.315;s.coatRoughness=.181;
  s.occlusion=.81;
 }else if(kind==705u){
  let q=vec2f(abs(uv.x-.5),abs(uv.y-.36)*1.93);
  let edge=abs(q.x-.441);
  let seal=abs(q.x+q.y*.781-.285);
  let crest=abs(q.x+abs(fract(uv.y*7.)-.5)*.263-.234);
  let dye=min(edge,min(seal,min(abs(seal-.049),crest)));
  let trim=(1.-smoothstep(.006,.021,dye))*smoothstep(.089,.29,grain);
  let fiber=sin(uv.x*717.)*.035+sin(uv.y*1329.)*.034;
  s.albedo=mix(f.color.rgb*vec3f(1.22,.717,.61),vec3f(.704,.361,.091),trim);
  s.albedo*=.62+grain*.661+fiber*near;
  s.emission=s.albedo*.128;
  s.metallic=.05+.31*trim;s.roughness=.616;
 }else if(kind==711u){
  let code=round(f.color.a*10.);
  let lit=f.material.z;
  let dye=smoothstep(.18,.87,f.material.x);
  let spark=mix(vec3f(.971,.038,.016),vec3f(1.,.509,.089),dye);
  if(code==2.){
    let petal=fract(uv.x*8.+.5)-.5;
    let seam=1.-smoothstep(.028,.083,.5-abs(petal));
    let line=abs(uv.y-.49)+.143*abs(petal);
    let face=vec2f(fract(uv.x*4.)-.5,uv.y-.5);
    let d=length(face*vec2f(.691,1.));
    let ring=min(abs(d-.221),abs(d-.185));
    let wing=abs(face.y)*.72+abs(face.x)*.51;
    let ray=abs(wing-.123);
    let emblem=min(min(ring,ray),wing-.05);
    let signet=(1.-smoothstep(.007,.021,emblem))*near;
    let trim=1.-smoothstep(.018,.036,abs(abs(uv.y-.5)-.348));
    let wick=(1.-smoothstep(.014,.519,line))*(.93+.148*grain);
    let skin=1.-.957*max(max(trim,seam),signet);
    s.albedo=spark*skin*.233;
    let light=mix(vec3f(1.,.145,.046),vec3f(1.,.761,.266),dye);
    let fleck=noise(uv*vec2f(38.,72.)+f.material.x);
    let fiber=.64+.38*fleck+.11*grain;
    s.emission=skin*fiber*(spark*(.054+lit*1.66)+light*lit*2.849*wick);
    s.metallic=.04;
    s.roughness=.392;
  }else{
    s.metallic=select(.88,.06,code==3.);
    s.roughness=.34;
    s.emission=lit*f.color.rgb*.32;
  }
 }else if(kind==706u){
  let strand=f.color.r<.5;
  let span=select(1.,f.color.r,strand);
  let v=uv.y;
  let fall=v-time*f.material.x+f.material.y*4.;
  let track=vec2f(uv.x*span+f.color.g+sin(19.*v+time*1.36)*.003,fall);
  let seam=noise(track*vec2f(11.3,9.1));
  let curl=noise(track*vec2f(27.9,24.3)+seam*1.71);
  let grainJet=noise(track*vec2f(104.,51.)+curl*.89);
  let drops=mix(.5,noise(track*vec2f(210.,72.)+grainJet*.57),near);
  let jets=smoothstep(.21,.83,.546*seam+.331*curl+.229*grainJet);
  let foam=smoothstep(.338,.827,.49*grainJet+.33*drops+.18*curl+.26*v);
  let froth=saturate(.733*foam+.377*jets+.311*v+select(0.,.297,strand));
  let white=vec3f(.78,.94,.964);
  s.albedo=mix(vec3f(.054,.224,.261),white,froth);
  s.emission=s.albedo*(.19+.24*foam);
  s.metallic=0.;s.roughness=.074+.459*froth;
  s.normal=unit(s.normal+vec3f(curl-.5,grainJet-.5,0.)*1.53);
  let rim=abs(uv.x-.5)+(grainJet-.5)*select(.093,.241,strand);
  let side=1.-smoothstep(select(.343,.04,strand),.5,rim);
  let spray=select(.21+.56*jets+.23*foam,smoothstep(.475,.912,.36*curl+.41*grainJet+.23*drops),strand);
  s.opacity=side*spray;
 }else if(kind==707u){
  let v=uv-.5;
  let r=dot(v,v);
  let pulse=.854+.113*sin(time*5.1+p.y*.51)+.072*sin(time*8.56+p.x*.37);
  s.albedo=vec3f(0.);
  s.emission=vec3f(2.831,.713,.116)*pulse;
  s.opacity=(.187*exp(-r*25.)+.371*exp(-r*95.))*smoothstep(1.3,3.7,length(f.world-frame.eye.xyz));
 }
}
`;
