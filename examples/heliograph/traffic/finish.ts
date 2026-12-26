export const trafficSurfaceWGSL = /* wgsl */ `
if(materialVariant()==2000u){
 let u=uv.x;
 let a=6.2831853*(uv.y-.25);
 let skin=uv*vec2f(32.,48.);
 let d=abs(fract(skin)-.5);
 let width=min(.48,max(uvWidth.x*32.,uvWidth.y*48.))+.009;
 let seam=smoothstep(.482-width,.499,max(d.x,d.y))*.038/(.038+width);
 let rib=smoothstep(.358,.5,d.y)*(1.-smoothstep(.25,.6,width));
 let grain=worldNoise(uv*vec2f(1367.,1024.));
 let panel=hash(floor(skin));
 let wash=worldNoise(uv*vec2f(221.,44.));
 let cuff=u+.029*sin(a);
 let pearl=vec3f(.807,.79,.69);
 let blue=vec3f(.019,.092,.129);
 let oxide=vec3f(.743,.083,.023);
 var coat=pearl;
 if(u<.22||u>.90){coat=blue;}
 if(abs(u-.224)<.023||abs(u-.25)<.0035){coat=oxide;}
 let belt=smoothstep(.52,.57,-sin(a));
 coat=mix(coat,blue,belt);
 if(abs(cuff-.69)<.048||abs(cuff-.755)<.005){coat=oxide;}
 if(abs(cuff-.797)<.007){coat=blue;}
 if(abs(u-.889)<.004){coat=vec3f(.953,.417,.067);}
 let weave=.717+.077*panel+.12*grain+.162*wash-.15*seam-.092*rib;
 s.albedo=coat*weave;
 s.occlusion=.983-.58*seam;
 s.roughness=.398+.197*wash;
 s.metallic=.114;
 s.coat=.269;
 s.coatRoughness=.31;
 s.emission=vec3f(0.);
 return s;
}
if(materialVariant()==2002u){
 let seam=1.-smoothstep(.01,.036,abs(fract(uv.y*12.)-.5));
 let base=select(vec3f(.024,.127,.169),vec3f(.733,.746,.691),uv.y>.382);
 let slit=abs(uv.y-.819-.089*cos(uv.x*6.283));
 let stripe=1.-smoothstep(.105,.109,slit);
 let brake=1.-smoothstep(.027,.038,abs(uv.y-.637));
 let red=vec3f(.803,.117,.036);
 let hinge=abs(uv.x-.5);
 let edge=1.-smoothstep(.012,.019,abs(hinge-.174));
 s.albedo=mix(base,red,max(stripe,brake));
 s.albedo*=.714+.29*worldNoise(p*.21)-.24*seam-.61*edge;
 s.metallic=.44;
 s.roughness=.383;
 s.coat=.37;
 return s;
}
if(materialVariant()==2004u){
 let m=round(f.color.a*10.);
 let mask=abs(fract(uv.x*13.)-.5);
 let rib=smoothstep(.16,.296,mask)*(1.-smoothstep(.016,.05,uvWidth.x));
 let edge=1.-smoothstep(.012,.088,min(.5-abs(uv.x-.5),.5-abs(uv.y-.5)));
 let flake=mix(.5,noise(uv*121.),1.-smoothstep(.002,.012,max(uvWidth.x,uvWidth.y)));
 s.albedo*=.884+.18*flake-.156*edge-.225*rib;
 if(m==8.){
  let anode=select(.045,.407,max(max(f.color.r,f.color.g),f.color.b)>.089);
  s.albedo=vec3f(.8,.909,.98)*anode*(.77+.29*flake);
 }
 s.metallic=.49;
 s.roughness=.54-.125*flake;
 return s;
}
if(materialVariant()==2001u||materialVariant()==2003u){
 let code=round(f.color.a*10.);
 let fleck=noise(p*2.37);
 let fade=noise(p*.211);
 s.albedo*=.747+.17*fleck+.226*fade;
 s.metallic=select(.21,.77,code==8.);
 s.roughness=.281+.193*fade;
 s.occlusion=.977;
 if(code==5.){s.emission=f.color.rgb*3.84;}
 if(code==7.||code==4.){
  s.albedo*=.59;
  s.metallic=.682;s.roughness=.081;
  s.coat=.89;s.coatRoughness=.112;
  if(code==4.){s.emission=vec3f(.16,.083,.044);}
 }
 return s;
}
`;
