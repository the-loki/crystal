export const quarrySurfaceWGSL = /* wgsl */ `
{
 let id=materialVariant();
 if(id==1305u){
   let veins=noise(p*.073);
   let grit=noise(p*.837);
   let cobble=noise(p*2.411);
   let run=noise(uv*vec2f(67.1,4.2)+.46*veins);
   let face=smoothstep(.14,.61,1.-s.normal.y);
   let erosion=.58*veins+.28*run+.14*grit;
   let course=.53+.63*erosion+.22*cobble;
   s.albedo*=course*(1.-.35*face);
   s.albedo+=vec3f(.089,.046,.017)*smoothstep(.59,.82,erosion);
   s.normal=unit(s.normal+vec3f(grit-.5,cobble-.5,veins-.5)*.385);
   let earth=mix(vec3f(.294,.124,.079),vec3f(.54,.367,.205),smoothstep(78.,352.,f.world.y));
   s.albedo=mix(earth,s.albedo,smoothstep(0.,.97,f.color.a+.073*grit));
   s.occlusion=.81+.19*grit;
   s.roughness=.923;
   return s;
 }
 if(id==1304u){
   let q=f.world.xz;
   let ripple=cos(dot(q,vec2f(.93,.68))+time*.58)+.45*sin(dot(q,vec2f(1.314,1.062))-time*.98);
   let salt=noise(q*.054);
   let ripple2=sin(dot(q,vec2f(.37,-.43))-time*.48+salt*2.67);
   let brine=noise(q*.0127);
   let basin=abs(uv-.5);
   let scale=max(basin.x,basin.y);
   let fan=noise(vec2f(uv.x*5.41,uv.y*1.81)+brine*.67);
   let margin=scale+.046*(salt-.5)+.07*(fan-.5);
   let mineral=smoothstep(.34,.5,margin);
   let lime=smoothstep(.466,.53,margin);
   let streak=.5+.5*cos(margin*138.91+brine*4.);
   s.albedo*=.52+.337*brine+.269*fan;
   s.albedo=mix(s.albedo,vec3f(.172,.491,.421),mineral*(.613+.379*streak));
   s.albedo=mix(s.albedo,vec3f(.682,.598,.43),lime*(.62+.37*salt));
   s.normal=unit(s.normal+vec3f(ripple,.0,ripple2)*.019);
   s.roughness=.142+.082*salt+.171*lime;
   s.metallic=.093;
   s.coat=.325;
   s.coatRoughness=.133;
   return s;
 }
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
  if(finish==15u){
    let radial=length(uv-.5);
    let wake=sin(276.*radial-time*2.8);
    let film=noise(p*.13+time*.021);
    s.albedo*=.738+.464*film;
    s.roughness=.164;
    s.normal=unit(s.normal+vec3f(wake,.0,film-.5)*.037);
    s.metallic=.127;
  }
  if(finish==13u||finish==14u){
   let concrete=finish==13u;
   let panel=f.world.xz/vec2f(14.2,10.4);
   let slab=abs(fract(panel)-.5);
   let joint=smoothstep(.489,.499,max(slab.x,slab.y));
   let grime=noise(p*.165);
   let ochre=noise(p*.029);
   let grit=noise(p*2.56);
   let tone=.57+.31*grime+.26*ochre+.14*grit;
   let joints=(.82+.36*hash(floor(panel)))*(1.-.41*joint);
   s.albedo*=tone*select(1.,joints,concrete);
   s.albedo+=vec3f(.043,.021,.007)*grime;
   s.roughness=.673+.13*grime;
   if(!concrete){
     let lane=f.world.xz+vec2f(9684.,3006.);
     let row=round(lane.x/63.18);
     let falloff=vec2f(lane.x-row*63.18,abs(lane.y)-13.84);
     let pool=exp(-dot(falloff,falloff)*.00221)*(1.-smoothstep(31.,32.,row));
     s.emission+=s.albedo*vec3f(.068,.117,.192)*night*pool;
   }
  }
  if(finish==11u||finish==12u){
    let panes=select(vec2f(19.,2.),vec2f(12.,8.),finish==12u);
    let pane=uv*panes;
    let edge=abs(fract(pane)-.5);
    let footprint=uvWidth*panes;
    let seam=smoothstep(vec2f(.426)-.35*footprint,vec2f(.476)+.35*footprint,edge);
    let bars=max(seam.x,seam.y)*(1.-smoothstep(.27,.89,max(footprint.x,footprint.y)));
    let variation=hash(floor(pane)+floor(f.world.xz/73.));
    s.albedo=mix(s.albedo*(.61+.55*variation),vec3f(.084,.094,.104),bars);
    s.metallic=.743;
    s.roughness=.161+.182*bars;
    s.coat=.297;
    if(finish==11u){
      let lit=smoothstep(.242,.29,variation);
      let tint=mix(vec3f(.597,.78,1.),vec3f(1.,.586,.239),smoothstep(.286,.64,variation));
      s.emission+=tint*night*lit*(1.-bars)*(.35+.74*variation);
    }
  }
  if(finish==9u||finish==10u){
    let pitch=select(84.,48.,uv.x<1.5);
    let ribs=cos(pitch*6.2831853*uv.x)*(1.-smoothstep(.19,.632,uvWidth.x*pitch));
    let drip=noise(vec2f(uv.x*173.4,uv.y*7.27));
    let stone=noise(p*.34);
    let wash=noise(p*.07);
    let raw=finish==9u;
    let film=select(.056,.027,raw)*ribs;
    s.albedo*=.677+film+.111*drip+.142*stone+.19*wash;
    s.albedo+=vec3f(.021,.007,.003)*drip;
    s.roughness=select(.471,.782,raw)+.07*stone;
    s.metallic=select(.398,.023,raw);
    s.normal=unit(s.normal+vec3f(film,film*.54,-film));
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
