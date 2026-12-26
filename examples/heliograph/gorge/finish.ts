export const gorgeSurfaceWGSL = /* wgsl */ `
if(materialVariant()==1707u){
 let u=dot(f.world.xz-vec2f(-7768.,6392.),vec2f(.46947156,.88294759));
 let progress=(u+720.)/1440.;
 let state=smoothstep(-.013,.013,f.material.z-progress);
 let wave=fract(progress-time*.32);
 let strobe=1.-smoothstep(.03,.16,wave);
 let guide=mix(vec3f(1.,.196,.023),vec3f(.026,.516,1.),state);
 s.emission=guide*(1.26+strobe*5.93+.53*state);
 s.albedo*=.12;
 return s;
}
if(materialVariant()==1703u){
 let radius=uv.y*38.;
 let angle=uv.x*6.283185;
 let local=radius*vec2f(-sin(angle),cos(angle));
 let width=clamp(max(length(worldDx),length(worldDy))*.39,.044,1.13);
 let panel=abs(fract(local/4.5)-.5);
 let groove=1.-smoothstep(.003,.013+.2*width,min(panel.x,panel.y));
 let grit=worldNoise(p*8.67);
 let wear=worldNoise(p*2.73);
 let coat=mix(vec3f(.016,.057,.071),vec3f(.076,.145,.154),grit+.27*wear);
 let seam=abs(fract(uv.x*16.)-.5);
 let rim=smoothstep(25.,25.+width,radius)*(1.-smoothstep(32.,32.+width,radius));
 let swatch=1.-smoothstep(.31,.34+width*.044,abs(fract(uv.x*58.+radius*.129)-.5));
 let bar=1.-smoothstep(.11,.161+width,abs(fract(uv.x*32.)-.5));
 let trim=1.-smoothstep(.18,.23+width,min(abs(radius-23.8),abs(radius-33.7)));
 let core=1.-smoothstep(.24,.31+width,abs(radius-13.6));
 let tick=bar*smoothstep(17.,17.21,radius)*(1.-smoothstep(21.,21.3,radius));
 let center=abs(local);
 let cross=1.-smoothstep(.27,.45+width,min(center.x,center.y));
 let notch=1.-smoothstep(.52,.68+width,abs(max(center.x,center.y)-9.));
 let mark=notch*step(5.,min(center.x,center.y))+cross*(1.-smoothstep(3.,4.1,radius));
 let paint=mix(vec3f(.015,.035,.056),vec3f(.761,.315,.038),swatch);
 s.albedo=mix(coat,paint,rim);
 s.albedo=mix(s.albedo,vec3f(.795,.793,.74),saturate(trim+tick+mark));
 s.albedo*=.59+.17*grit+.35*wear-.29*groove/(1.+width);
 let ring=1.-smoothstep(.52,.76+width,abs(radius-35.));
 let sweep=step(uv.x,clamp(f.material.z,0.,1.));
 let light=mix(vec3f(1.,.261,.027),vec3f(.054,.941,1.),sweep);
 s.emission=light*(ring*(.37+.86*step(.08,seam))+core*1.13+mark*.42);
 s.roughness=.503+.17*grit;
 s.metallic=.41;
 return s;
}
if(materialVariant()==1701u||materialVariant()==1702u||materialVariant()==1704u||materialVariant()==1705u||materialVariant()==1706u){
 let code=round(f.color.a*10.);
 let tile=abs(fract(uv*vec2f(2.,3.))-.5);
 let joint=1.-smoothstep(.024,.053,min(tile.x,tile.y));
 let grit=noise(uv*vec2f(66.,28.));
 let streak=noise(uv*vec2f(15.,2.3));
 let fine=1.-smoothstep(.014,.11,max(uvWidth.x,uvWidth.y));
 s.albedo*=.81+fine*(.198*grit+.134*streak-.156*joint);
 s.occlusion=.96;
 s.coat=.47;
 s.coatRoughness=.16;
 s.metallic=.37;
 s.roughness=.223+.176*grit;
 if(code==7.||code==4.){
  s.metallic=.69;
  s.roughness=.107;
  if(code==4.){s.emission=vec3f(.293,.176,.073)*(.67+.439*noise(uv*vec2f(9.,3.)));}
 }
 if(code==5.){s.emission=f.color.rgb*select(3.14,.029+6.35*f.material.z,materialVariant()==1704u);}
 return s;
}
if(materialVariant()==1700u){
 let code=round(f.color.a*10.);
 let wear=worldNoise(p*.173);
 let speck=worldNoise(p*3.76);
 s.albedo*=.796+.26*wear+.095*speck;
 s.roughness=.45+.24*wear;
 s.metallic=.14;
 s.occlusion=.947;
 if(code==1.||code==2.){
  let rel=f.world.xz-vec2f(-7768.,6392.);
  let axis=vec2f(.46947156,.88294759);
  let u=dot(rel,axis);
  let v=abs(dot(rel,vec2f(-axis.y,axis.x)));
  let width=clamp(max(length(worldDx),length(worldDy))*.3,.016,1.);
  let near=1.-smoothstep(.09,.41,width);
  let dust=worldNoise(vec2f(u*.073,v*1.411));
  let grit=worldNoise(f.world.xz*14.2);
  if(code==1.){
   let lane=(v-3.)/4.25;
   let wearTrack=abs(abs(fract(lane)-.5)-.217);
   let tire=(1.-smoothstep(.06,.179,wearTrack))*step(3.,v)*step(v,20.);
   let border=min(abs(v-3.),abs(v-20.));
   let edge=1.-smoothstep(.093,.118+width,border);
   let line=1.-smoothstep(.046,.086+width,abs(fract(lane+.5)-.5)*4.25);
   let dash=1.-smoothstep(2.2,2.31+width,abs(fract(u/12.)-.5)*12.);
   let hatch=1.-smoothstep(.136,.19+width,abs(fract((u+v)*.327)-.5));
   let joint=1.-smoothstep(.054,.116+width,abs(fract(u/96.+.5)-.5)*96.);
   let paint=(.56+.51*grit+.2*speck)*(.24/(.24+width));
   s.albedo*=.69+.46*dust+.56*grit-.217*tire-.311*joint;
   s.albedo+=vec3f(.835,.829,.759)*line*dash*paint*step(4.,v)*step(v,19.);
   s.albedo+=vec3f(.971,.61,.114)*paint*(edge+.73*near*hatch*smoothstep(20.4,21.,v));
   s.roughness=.724-.148*tire+.089*dust;
  }else{
   let tie=1.-smoothstep(.201,.21+width,abs(fract(u/1.44)-.5));
   s.albedo*=.37+.53*grit+.41*dust-.33*tie*near;
   s.roughness=.886;
  }
  s.metallic=.034;
 }
 if(code==6.){
  let pour=vec2f(dot(f.world.xz,vec2f(.147,.11)),f.world.y*.164);
  let seam=abs(fract(pour.y)-.5);
  let streak=worldNoise(pour*vec2f(3.88,.19)+.12*wear);
  let width=max(length(worldDx),length(worldDy))*.164;
  s.albedo*=.53+.52*streak+.21*wear-.2*(1.-smoothstep(.008,.016+width,seam))/(1.+120.*width);
  s.roughness=.87;
  s.metallic=.04;
 }
 if(code==8.||code==9.){
  s.roughness=.285+.19*wear;
  s.metallic=select(.78,.29,code==9.);
  s.coat=.19;
  s.coatRoughness=.27;
 }
 if(code==4.){
  let cell=vec2f(dot(f.world.xz,vec2f(.351,.267)),f.world.y*.376);
  let lit=hash(floor(cell));
  s.albedo*=.49;
  s.roughness=.16;
  s.metallic=.67;
  s.emission=vec3f(.91,.61,.36)*(.027+.136*lit);
 }
 if(code==5.){s.emission=f.color.rgb*2.54;}
 return s;
}
`;
