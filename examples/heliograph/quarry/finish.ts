export const quarrySurfaceWGSL = /* wgsl */ `
{
 let id=materialVariant();
 if(id==1303u){
   let boulder=noise(p*.46);
   let grit=noise(p*1.417);
   let patina=noise(p*.076);
   s.albedo*=.57+.512*boulder+.29*grit+.24*patina;
   s.normal=unit(s.normal+vec3f(boulder-.5,.062,grit-.5)*.583);
   s.roughness=.934;
   return s;
 }
 if(id==1302u){
  let lump=noise(uv*vec2f(19.1,29.5));
  let grit=noise(uv*vec2f(78.3,87.37));
  s.albedo*=.47+.746*lump+.28*grit;
  s.normal=unit(s.normal+vec3f(lump-.5,.02,grit-.5)*.52);
  s.roughness=.876;
  return s;
 }
 if(id==1301u){
  let broad=noise(p*.0138);
  let crust=noise(p*.174);
  let dust=noise(p*1.57);
  let washout=noise(uv*vec2f(.037,6.5));
  let drift=.064*(noise(uv*vec2f(.021,3.8))-.5)+.022*(washout-.5);
  let width=abs(uv.y+drift);
  let rim=smoothstep(.699,.978,width+crust*.059);
  let compact=abs(width-.448);
  let rut=abs(compact-.155);
  let footprint=max(.001,uvWidth.y);
  let groove=1.-smoothstep(.031,.092+.47*footprint,rut);
  let baseDust=mix(vec3f(.182,.094,.051),vec3f(.296,.186,.112),broad*.62+crust*.38);
  s.albedo=mix(baseDust,vec3f(.421,.235,.118),rim);
  let shale=noise(p*4.61);
  let gravel=smoothstep(.52,.82,.43*dust+.51*shale+.084*washout);
  s.albedo*=.69+.22*crust+.14*dust+.22*washout+.138*gravel;
  s.albedo*=1.-groove*(.104+.29*washout)*(1.-smoothstep(.01,.23,footprint));
  s.normal=unit(s.normal+vec3f(shale-.5,.04,dust-.5)*(.071+gravel*.21));
  s.roughness=.864-.072*groove;
  return s;
 }
 if(id==1300u){
  let finish=u32(round(f.color.a*16.));
  s.occlusion=1.;
  s.roughness=.52;
  s.metallic=.18;
  let night=1.-smoothstep(.2,2.08,frame.radiance.g);
  if(finish==16u||finish==1u||finish==2u){
   let raw=finish==16u;
   let footprint=max(uvWidth.x,uvWidth.y);
   let angle=uv.x*6.2831853;
   let shaft=uv.x>1.5;
   let paintUV=select(uv,5.*vec2f(cos(angle),sin(angle))+uv.y*vec2f(.5,.27),shaft);
   let broad=noise(paintUV*4.52+f.color.rg*3.87);
   let pits=noise(paintUV*32.21);
   let streak=noise(paintUV*vec2f(43.13,6.91)+pits*.413);
   let fine=noise(paintUV*vec2f(88.07,142.39))-.5;
   let patina=.49*broad+.3*streak+.21*pits;
   let detail=1.-smoothstep(.017,.093,footprint);
   let inner=abs(uv-.5);
   let edge=select(.5-max(inner.x,inner.y),.5-inner.y,shaft);
   let trim=1.-smoothstep(.009,.041,edge);
   let scratch=smoothstep(.75,.91,patina+trim*.29+fine*.15)*detail;
   let wash=1.-.196*(1.-patina)-.14*(1.-smoothstep(.026,.134,edge))+.07*fine*detail;
   s.albedo*=wash;
   s.albedo=mix(s.albedo,vec3f(.276,.094,.028),scratch*.9);
   let flake=1.-smoothstep(.003,.01,edge);
   s.albedo+=vec3f(.072,.064,.052)*flake*detail;
   s.albedo+=vec3f(.043,.021,.012)*max(s.normal.y,0.)*(.32+patina);
   s.occlusion=.88+.12*broad;
   s.metallic=select(.247,.741,raw)+.17*flake*detail;
   s.roughness=select(.553,.468,raw)+.26*(patina-.5)+.17*scratch;
  }
  if(finish==2u){
   let stripe=abs(fract(4.*uv.x+uv.y)-.5);
   let footprint=4.*uvWidth.x+uvWidth.y;
   s.albedo*=mix(.059,1.,mix(smoothstep(.209-footprint*.42,.232+footprint*.42,stripe),.56,smoothstep(.19,.93,footprint)));
  }
  if(finish==8u){
    let moving=vec2f(uv.x*4.,32.*uv.y+time*.95);
    let grain=noise(moving*3.7);
    let seam=abs(fract(moving.y*.47)-.5);
    let edge=smoothstep(.38,.47,abs(uv.x-.5));
    s.albedo=mix(vec3f(.073,.048,.037),vec3f(.356,.124,.048),grain);
    s.albedo*=1.-edge*.81-.13*(1.-smoothstep(.013,.036,seam));
    s.roughness=.859;
  }
  if(finish==7u){
    let plate=uv*2.-1.;
    let r=length(plate);
    let sector=abs(fract(atan2(plate.y,plate.x)*1.909859+.47*r)-.5);
    let seam=1.-smoothstep(.013,.033,sector);
    let grain=noise(plate*32.51);
    let race=1.-smoothstep(.015,.029,abs(r-.706));
    let hub=1.-smoothstep(.153,.161,r);
    s.albedo=mix(vec3f(.071,.088,.094),vec3f(.015,.024,.035),seam);
    s.albedo*=.79+.39*grain;
    s.albedo=mix(s.albedo,vec3f(.28,.22,.136),race);
    s.albedo=mix(s.albedo,vec3f(.012,.063,.089),hub);
    s.metallic=.68;
    s.roughness=.36;
    s.emission+=vec3f(.08,.61,.849)*(1.-smoothstep(.006,.016,abs(r-.21)));
  }
  if(finish==3u){
    s.roughness=.152;
    s.metallic=.77;
    s.coat=.66;
    s.emission+=vec3f(1.,.598,.256)*night*.83;
  }
  if(finish==4u||finish==5u||finish==6u){
    let blink=.22+4.6*pow(.5+.5*cos(time*5.118+f.world.x*.009),13.);
    var power=mix(1.6,4.3,night);
    if(finish==5u){power*=blink;}
    if(finish==6u){
      let delta=f.world.xz+vec2f(8620.,5350.);
      let sweep=pow(.5+.5*cos(atan2(delta.x,delta.y)-time*2.6),6.);
      let focus=saturate(f.material.z);
      s.albedo=mix(vec3f(.996,.279,.037),s.albedo,focus);
      power=.734+night*1.22+focus*(1.8+4.44*sweep);
    }
    s.emission=s.albedo*power;
  }
  return s;
 }
}
`;
