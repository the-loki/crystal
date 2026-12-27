export const cladding = /* wgsl */ `
 if(kind==1600u||kind==1605u){
  let night=1.-smoothstep(.19,2.07,frame.radiance.g);
  let above=f.world.y-512.32;
  // Resolve ties consistently on the 45 degree chamfers.
  let front=abs(s.normal.z)>abs(s.normal.x)+.001;
  let vertical=abs(s.normal.y)<.614;
  let wall=select(select(q,vec2f(select(q.y,q.x,front),above),vertical),uv*.55+vec2f(2.3,3.7),kind==1605u);
  let ao=noise(wall*.58);
  let chips=noise(wall*8.79);
  let near=1.-smoothstep(.005,.057,pixel);
  let film=mix(.5,noise(wall*61.89),near);
  let patina=noise(wall*vec2f(8.424,1.821));
  let water=.324*ao+.231*patina+.219*chips+.226*film;
  let dust=(1.-smoothstep(.02,.64,above))*(.261+.317*chips);
  let frontPanel=wall/vec2f(2.48,1.44);
  let cell=abs(fract(frontPanel)-.5);
  let metres=(.5-cell)*vec2f(2.48,1.44);
  let edge=min(metres.x,metres.y);
  let readable=1.-smoothstep(.056,.263,pixel);
  let width=min(.127,.42*pixel);
  let crease=(1.-smoothstep(.004,.018+width,edge))*readable*.042/(.042+width);
  let seam=.446*crease;
  let stud=length(metres-vec2f(.079,.074));
  let fastener=(1.-smoothstep(.012,.026+width,stud))*readable;
  let bevel=(1.-smoothstep(.0,.015+width,abs(edge-.031)))*readable;
  let oxide=smoothstep(.565,.8,patina*.47+chips*.24+ao*.29);
  let station=q.x< -27.&&abs(q.y+51.)<13.9;
  s.albedo*=.689+.326*water+.094*hash(floor(frontPanel));
  s.albedo=mix(s.albedo,vec3f(.296,.158,.087),dust*.36);
  if(layer==4u||layer==7u){
    let bars=(1.-smoothstep(.017,.031+.427*pixel,abs(fract(wall.x/1.28)-.5)))*(1.-smoothstep(.21,.58,pixel));
    let glass=s.albedo;
    let energy=hash(floor(wall/vec2f(1.28,4.63)));
    s.albedo=mix(glass*.52,vec3f(.031,.049,.051),bars);
    s.metallic=.61;
    s.roughness=.106+.076*patina+.16*bars;
    s.normal=unit(s.normal+vec3f(.008,.01,.006)*(energy-.5));
    s.coat=.681;
    s.coatRoughness=.102;
    let lit=smoothstep(.229,.525,energy)*(1.-bars);
    let amber=mix(vec3f(.45,.65,1.),vec3f(1.,.65,.247),energy);
    s.emission=amber*lit*(night*.324+.016);
    if(station && vertical){
      let level=select((above-1.716)/1.829,select((above-5.62)/2.646,(above-20.5)/3.19,above>16.),above>5.);
      let h=saturate(level);
      let recess=smoothstep(.1,.31,h)*(1.-smoothstep(.75,1.,h));
      let reveal=(1.-smoothstep(.017,.047+width,abs(h-.714)))*readable;
      let rail=1.-smoothstep(.012,.034+width,abs(h-.153));
      let blind=fract(11.*h);
      let louvre=smoothstep(.5,.7,blind)*(1.-smoothstep(.93,1.,blind))*smoothstep(.56,.61,h)*readable;
      let sky=vec3f(.023,.066,.089)*(.24+.76*energy);
      let cavity=mix(vec3f(.058,.089,.116),vec3f(.186,.14,.094),energy)*recess;
      s.albedo=mix(s.albedo,sky+cavity*.17,.68*(1.-bars))*(1.-.23*louvre);
      s.emission=(1.-bars)*(.044*sky+amber*lit*(reveal*(.177+night*.93)+recess*(.044+.23*night)));
      s.metallic=.48+.36*bars;
      s.roughness+=.176*louvre+.25*rail;
      s.occlusion=.65+.27*recess;
    }
  }
  if(layer==8u||layer==9u||layer==10u){
    let weld=smoothstep(.62,.86,water+.21*bevel);
    let dustBand=smoothstep(.61,.91,.67*patina+.33*ao)*readable;
    s.albedo*=1.-seam-.331*fastener-.148*oxide;
    s.albedo+=vec3f(.067,.062,.05)*(bevel*.46+weld+fastener*.33);
    s.albedo=mix(s.albedo,vec3f(.297,.196,.114),dustBand*.31);
    if(station){
      let apronShade=.368*(1.-smoothstep(.01,.59,abs(above-4.37)))+.23*(1.-smoothstep(.0,1.7,abs(above-17.573)));
      s.albedo*=1.-apronShade;
    }
    s.albedo+=vec3f(.046,.049,.053)*smoothstep(.732,.846,water)*near;
    s.roughness+=.168*water-.104*near+.129*oxide-.146*weld;
    if(layer!=8u){
      s.coat=.192;
      s.coatRoughness=.298;
    }
    let grainN=vec3f(film-.5,patina-.5,chips-.5);
    s.normal=unit(s.normal+grainN*near*.064);
    s.occlusion=.967-seam*.61-.187*fastener;
  }
 }
`;
