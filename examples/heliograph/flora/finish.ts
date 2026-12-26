export const floraSurfaceWGSL = /* wgsl */ `
if(materialVariant()>=1900u&&materialVariant()<1950u){
  let kind=materialVariant();
  if(kind==1910u){
    let r=length(uv*2.-1.);
    let fall=1.-smoothstep(.18,1.,r);
    let fade=1.-smoothstep(18.,67.,length(frame.eye.xyz-f.world));
    s.albedo=vec3f(.007,.003,.002);
    s.metallic=.99;
    s.roughness=.989;
    s.occlusion=.071;
    s.opacity=.573*fall*fall*fade;
    return s;
  }
  let part=round(f.color.a*10.);
  let sun=unit(frame.sun.xyz);
  let view=unit(frame.eye.xyz-f.world);
  let footprint=max(length(worldDx),length(worldDy));
  let fine=1.-smoothstep(.033,.267,footprint);
  let warmth=worldNoise(p*.97);
  s.metallic=0.;
  s.roughness=.863;
  s.occlusion=.81;
  if(part==1.){
    let mark=worldNoise(uv*vec2f(11.,3.));
    let ridge=worldNoise(uv*vec2f(41.,9.)+mark*1.23);
    let relief=1.-smoothstep(.006,.036,max(uvWidth.x,uvWidth.y));
    let ring=sin(f.world.y*37.+2.*mark)*(1.-smoothstep(.014,.061,footprint));
    let lengthwise=mix(.5,worldNoise(uv*vec2f(84.,11.)+ridge*.45),relief);
    let cut=smoothstep(.21,.71,.67*lengthwise+.24*mark+.18*ridge);
    let band=sin(uv.y*139.+1.61*mark)*(1.-smoothstep(.007,.029,uvWidth.y));
    let scales=smoothstep(-.84,-.38,band);
    let pore=mix(.5,worldNoise(p*54.),1.-smoothstep(.006,.029,footprint));
    let trunk=kind==1900u;
    let pigment=mix(vec3f(.43,.38,.26),vec3f(1.43,1.47,1.37),cut);
    let layers=select(vec3f(1.),mix(vec3f(.47,.48,.49),vec3f(1.19),scales),trunk);
    s.albedo*=mix(vec3f(1.),layers*pigment*(.83+.41*pore),fine);
    s.normal=unit(s.normal+fine*(vec3f(lengthwise-.5,cut-.5,mark-.5)*.42+vec3f(0.,band*.31,0.)));
    s.albedo*=mix(.794,.41+.44*mark+.67*ridge+select(.0,.19*ring,kind==1900u),fine);
    s.normal=unit(s.normal+.39*vec3f(ridge-.5,.22*mark,warmth-.5)*fine);
    return s;
  }
  if(part==10.){
    let side=abs(uv.x-.5)*2.;
    let rows=uv.y*9.4-side*1.93;
    let spine=1.-smoothstep(.012,.081,side);
    let rib=1.-abs(fract(rows)*2.-1.);
    let lobes=1.-smoothstep(.023,.088,max(uvWidth.x,uvWidth.y));
    let cut=smoothstep(.16,.66,side);
    if(lobes*cut>.65+rib*.93){discard;}
    s.albedo*=.801+.137*spine+mix(.23,rib*.449,lobes);
  }
  if(part==8.){
    let q=uv*2.-1.;
    let leafUV=uv*vec2f(8.,5.);
    let mass=worldNoise(leafUV+worldNoise(leafUV*.43));
    let sprays=worldNoise(uv*vec2f(20.,14.)+mass);
    let canopy=worldNoise(uv*vec2f(44.,29.)+sprays);
    let k=1.-smoothstep(.021,.146,max(uvWidth.x,uvWidth.y));
    let fleck=mix(.5,.41*mass+.34*sprays+.25*canopy,k);
    if(dot(q,q)>.72+(fleck-.5)*1.71){discard;}
    s.albedo*=.41+1.19*fleck;
    s.normal=unit(s.normal+vec3f(sprays-.5,canopy-.69,.5-mass)*.85*k);
  }
  if(part==5.||part==3.){
    let q=uv*2.-1.;
    let coverage=max(uvWidth.x,uvWidth.y);
    let w=worldNoise(vec2f(uv.x*6.,uv.y*8.));
    let angle=uv.y*11.+abs(q.x)*2.54+w*.66;
    let tip=fract(angle);
    let leaflet=1.-abs(tip*2.-1.);
    let detail=worldNoise(vec2f(uv.x*17.,uv.y*24.)+w*1.7);
    let sag=abs(q.y+.058*q.x);
    let canopy=q.x*q.x+.643*sag*sag;
    let grain=(.31*w+.26*leaflet+.43*detail);
    let k=1.-smoothstep(.026,.18,coverage);
    let cut=(canopy*.39+.41)-grain;
    let detailLevel=1.-smoothstep(.007,.028,coverage);
    let sprig=uv.x-.5-.04*sin(uv.y*6.);
    let track=uv.y-abs(sprig)*.47;
    let side=select(.31,0.,sprig>0.);
    let span=max(.17,1.-q.y*q.y*.8);
    let row=track*15.+side+.24*w;
    let along=abs(sprig)*2./span;
    let lobe=vec2f((along-.51)*2.,(fract(row)-.5)*2.47);
    let pinna=dot(lobe,lobe)-.9+detail*.17;
    let stem=abs(sprig)*22.-.54+.19*uv.y;
    let leafShape=min(stem,max(-track,min(pinna,canopy-.87+.74*detail)));
    if(mix(mix(canopy-.74,cut,k),leafShape,detailLevel)>.04){discard;}
    let lightness=mix(.932,.47+1.05*grain,k);
    s.albedo*=lightness*(1.-.27*detailLevel*smoothstep(.3,.85,abs(lobe.y)));
    s.normal=unit(s.normal+.32*detailLevel*vec3f(lobe.y,.63-sprig,.86-detail));
  }
  if(part==9.){
    let spray=worldNoise(p*vec2f(4.6,6.2));
    let shade=worldNoise(p*13.+spray*1.5);
    let small=smoothstep(.02,.13,footprint);
    s.albedo*=mix(.449+spray*.48+shade*.71,1.,small);
    s.normal=unit(s.normal+vec3f(shade-.5,spray-.4,.5-shade)*.64*(1.-small));
  }
  let leaf=worldNoise(uv*vec2f(7.,11.));
  let peak=smoothstep(.19,.84,uv.y);
  let lightness=1.-smoothstep(.26,.45,abs(uv.x-.5));
  let freckle=(leaf-.5)*fine;
  s.normal=unit(s.normal+vec3f(freckle,.24+freckle*.16,freckle*.6));
  s.normal=unit(s.normal+view*max(.0,.51-dot(view,s.normal)));
  let leafMat=part==5.||part==6.||part==9.||part==8.||part==10.;
  if(leafMat){
    s.normal=unit(s.normal+view*.042);
    s.albedo*=vec3f(.861,.875,.803);
  }
  let through=saturate(-dot(s.normal,sun));
  let rim=pow(saturate(-dot(sun,view)),3.);
  let energy=(.27*through+.73*rim)*(.046+.039*peak);
  s.occlusion=.64+.29*peak;
  s.albedo*=.847+.27*warmth+.29*freckle;
  if(part==4.){
   let edge=smoothstep(.36,.493,abs(uv.x-.5));
   let blade=sin(uv.x*34.+.58*leaf);
   s.albedo*=.91+.108*blade*fine+.2*lightness;
   s.albedo=mix(s.albedo,vec3f(.82,.616,.106),edge*.56*fine);
   s.roughness=.642;
  }
  if(part==5.||part==3.||part==6.){
    let mask=worldNoise(uv*vec2f(14.,9.));
    let shade=mix(.53+.9*mask,1.,smoothstep(.047,.37,footprint));
    s.albedo*=shade;
  }
  s.emission=s.albedo*frame.radiance.rgb*vec3f(1.13,1.,.51)*energy*s.occlusion;
  return s;
}
`;
