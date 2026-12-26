export const cladding = /* wgsl */ `
 if(kind==1600u||kind==1605u){
  let night=1.-smoothstep(.19,2.07,frame.radiance.g);
  let above=f.world.y-512.32;
  let front=abs(s.normal.z)>abs(s.normal.x);
  let vertical=abs(s.normal.y)<.614;
  let wall=select(select(q,vec2f(select(q.y,q.x,front),above),vertical),uv*.55+vec2f(2.3,3.7),kind==1605u);
  let ao=noise(wall*.58);
  let chips=noise(wall*8.79);
  let film=noise(wall*61.89);
  let near=1.-smoothstep(.005,.057,pixel);
  let patina=noise(wall*vec2f(8.424,1.821));
  let water=.324*ao+.231*patina+.219*chips+.226*film;
  let dust=(1.-smoothstep(.02,.64,above))*(.261+.317*chips);
  let frontPanel=wall/vec2f(2.48,1.44);
  let cell=abs(fract(frontPanel)-.5);
  let crease=(1.-smoothstep(.0,.007+pixel*.41,.5-max(cell.x,cell.y)))*(1.-smoothstep(.021,.129,pixel));
  let seam=.29*crease;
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
  }
  if(layer==8u||layer==9u||layer==10u){
    s.albedo*=1.-seam;
    s.albedo+=vec3f(.046,.049,.053)*smoothstep(.732,.846,water)*near;
    s.roughness+=.183*water-.104*near;
    if(layer!=8u){
      s.coat=.192;
      s.coatRoughness=.298;
    }
    let grainN=vec3f(film-.5,patina-.5,chips-.5);
    s.normal=unit(s.normal+grainN*near*.064);
    s.occlusion=.967-seam*.61;
  }
 }
`;
