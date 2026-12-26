export const wingPanels = /* wgsl */ `
  let x=abs(uv.x);
  let z=uv.y;
  let aa=max(.0004,max(uvWidth.x,uvWidth.y)*.56);
  let sweep=x-.23*z;
  let cuff=smoothstep(5.48-aa,5.48+aa,sweep);
  let keel=smoothstep(6.45-aa,6.45+aa,sweep);
  let tail=-z+.13*(3.-x);
  let trail=smoothstep(1.85-aa,1.85+aa,tail);
  let center=vec2f(x-3.512,z+.26);
  let radius=length(center);
  let hub=1.-smoothstep(1.164-aa,1.164+aa,radius);
  let inset=1.-smoothstep(.026-aa,.026+aa,abs(sweep-5.368));
  s.albedo=mix(s.albedo,dark,max(trail,inset));
  s.albedo=mix(s.albedo,orange,cuff);
  s.albedo=mix(s.albedo,dark,keel);
  s.albedo=mix(s.albedo,vec3f(.375,.371,.35),hub);
  s.metallic+=.5*hub;
  let vanes=sin(24.*atan2(center.y,center.x))*.047;
  let screw=length(vec2f(radius-1.132,vanes));
  let bolt=(1.-smoothstep(.009-aa,.009+aa,screw))*min(1.,.009/aa);
  let seat=(1.-smoothstep(.017-aa,.017+aa,screw))*min(1.,.017/aa);
  s.albedo=mix(s.albedo,vec3f(.139,.162,.175),seat);
  s.albedo*=1.-.84*bolt;
  let shin=abs(x+.043*z-2.558);
  let edgeCut=abs(z+.49*x-2.63);
  let panel=min(shin,edgeCut)*(1.-hub)+hub;
  var joint=min(abs(radius-1.164),min(abs(tail-1.864),panel));
  if(uv.x>0.&&x<3.4){
    let stripe=x-.383*z;
    let signal=1.-smoothstep(.036-aa,.036+aa,abs(stripe-2.224));
    if(z< -1.292){s.albedo=mix(s.albedo,orange,signal);}
  }
  if(x<2.576){
    let q=vec2f(x-1.93+.237*(z-.98),z-.98);
    let b=abs(q);
    let cut=max(max(b.x-.35,b.y-.396),(b.x+b.y-.658)*.707);
    let bay=1.-smoothstep(-aa,aa,cut);
    joint=min(joint,abs(cut));
    let lid=select(dark,vec3f(.532,.536,.522),uv.x>0.);
    s.albedo=mix(s.albedo,lid,bay);
    s.roughness+=.077*bay;
    let frameEdge=max(b.x-.281,b.y-.335);
    let grille=(1.-smoothstep(-aa,aa,frameEdge))*step(uv.x,0.);
    let shutter=.5+.5*cos(98.*(q.y-.12*q.x));
    let vent=mix(shutter,.5,smoothstep(.007,.032,aa));
    s.albedo=mix(s.albedo,vec3f(.105,.134,.152)*(.05+vent*vent),grille);
    s.metallic+=.28*grille;
    let link=max(abs(q.x-.111)-.092,abs(q.y+.238)-.031);
    let handle=(1.-smoothstep(-aa,aa,link))*step(0.,uv.x);
    s.albedo=mix(s.albedo,orange,handle);
    let latch=length(b-vec2f(.283,.32));
    let head=(1.-smoothstep(.017-aa,.017+aa,latch))*min(1.,.017/aa);
    s.albedo=mix(s.albedo,vec3f(.092,.106,.11),head);
  }
  let reveal=(1.-smoothstep(.023-aa,.023+aa,joint))*min(1.,.023/aa);
  let gap=(1.-smoothstep(.005-aa,.005+aa,joint))*min(1.,.005/aa);
  s.albedo*=1.-.14*reveal-.754*gap;
  s.occlusion*=1.-.368*gap;
  s.roughness+=.098*gap;
  exposureEdge=max(reveal,max(hub*.71,keel*.64));
  let hazard=sweep+z*.024;
  let bands=abs(fract(hazard*11.8+.5)-.5);
  let stripe=smoothstep(.197,.323,bands);
  let marking=step(6.084,hazard)*step(hazard,6.375)*step(-2.88,z);
  s.albedo=mix(s.albedo,vec3f(.796,.738,.636),marking*mix(stripe,.47,smoothstep(.01,.041,aa)));
`;

export const rudder = /* wgsl */ `
  let chord=cos(6.283185*uv.x);
  let axis=uv.y+.126*chord;
  let tip=smoothstep(.89-edge,.89+edge,axis);
  let band=smoothstep(.344-edge,.344+edge,axis);
  s.albedo=mix(mix(dark,orange,band),s.albedo,tip);
  let aa=max(.00045,max(uvWidth.x*2.31,uvWidth.y*.78));
  let section=mix(1.078,.36,uv.y);
  let hinge=(chord+.744)*section;
  let flap=1.-smoothstep(-aa,aa,hinge);
  let line=min(abs(hinge),1.416*abs(uv.y-.255));
  let gap=(1.-smoothstep(.006-aa,.006+aa,line))*min(1.,.006/aa);
  let head=length(vec2f(hinge-.042,(fract(uv.y*10.)-.5)*.142));
  let screw=(1.-smoothstep(.01-aa,.01+aa,head))*min(1.,.01/aa);
  let cap=smoothstep(.939-aa,.951+aa,chord);
  let rail=1.-smoothstep(.016-aa,.016+aa,abs(axis-.924));
  s.albedo*=1.-.326*flap-.611*gap;
  s.albedo=mix(s.albedo,vec3f(.155,.183,.203),max(cap,screw));
  s.albedo=mix(s.albedo,dark,rail*min(1.,.017/aa));
  s.metallic+=.53*cap;
  s.roughness+=.118*flap+.14*gap;
  exposureEdge=max(max(cap,flap*.51),1.-smoothstep(.018,.068,line));
  // A yellow rescue tab and a three-line inspection form sit below the serial.
  let q=vec2f(chord*section+.042,(uv.y-.347)*1.416);
  let tab=max(abs(q.x+.217)-.093,abs(q.y)-.037);
  let dash=max(abs(q.x-.011)-.092,abs(abs(q.y)-.024)-.005);
  let block=max(abs(q.x-.011)-.092,abs(q.y)-.006);
  let paper=1.-smoothstep(-aa,aa,min(dash,block));
  s.albedo=mix(s.albedo,vec3f(.914,.457,.024),1.-smoothstep(-aa,aa,tab));
  s.albedo=mix(s.albedo,vec3f(.772,.747,.665),paper*min(1.,.007/aa));
`;

// Frequencies use local coordinates so the grain stays fixed to a moving part.
export const coating = /* wgsl */ `
  if(id<=1204u||id==1208u||id==1209u||id==1211u||id==1213u){
    var factor=vec2f(1.);
    if(id==1200u||id==1211u){factor=vec2f(3.49,10.6);}
    if(id==1208u){factor=vec2f(4.172,4.67);}
    if(id==1209u){factor=vec2f(3.31,1.42);}
    let local=uv*factor;
    let aa=max(uvWidth.x*factor.x,uvWidth.y*factor.y);
    let close=1.-smoothstep(.003,.016,aa);
    let fleck=(noise(local*86.9)-.5)*close;
    let powder=(noise(local*23.7)-.5)*(1.-smoothstep(.012,.046,aa));
    let haze=noise(local*3.21)-.5;
    let brush=(noise(local*vec2f(159.,4.37))-.5)*(1.-smoothstep(.002,.012,uvWidth.x*factor.x));
    let chipped=smoothstep(.166,.446,.65*fleck+.59*powder+.37*haze)*exposureEdge;
    let scuffed=smoothstep(.26,.473,brush+.184*haze)*exposureEdge;
    let metal=id==1204u||id==1213u;
    let glaze=.074*haze+.099*powder+.106*fleck;
    let grit=select(.017,.145,metal)*brush;
    let worn=saturate(chipped+scuffed*.63);
    s.albedo*=1.+glaze+grit-.058*exposureEdge;
    s.albedo=mix(s.albedo,vec3f(.182,.193,.198),worn);
    s.coat*=1.-worn;
    s.metallic=mix(s.metallic,.69,worn);
    s.coatRoughness+=.041*fleck+.019*powder+.013*haze;
    s.roughness+=.054*fleck+.041*powder+.048*haze+grit+.051*exposureEdge;
  }
`;

export const nacelle = /* wgsl */ `
  let chin=abs(uv.x-.5)-.198;
  let panel=uv.y-.67+.68*chin;
  let cowl=smoothstep(-edge,edge,min(chin,-panel));
  let flag=smoothstep(-edge,edge,panel+.106);
  s.albedo=mix(dark,mix(s.albedo,orange,flag),cowl);
  s.metallic+=.35*(1.-cowl);
  let aa=max(.00035,max(uvWidth.x*2.331,uvWidth.y*2.612));
  let flank=(abs(uv.x-.5)-.295)*4.17;
  let station=uv.y*4.584;
  let latch=abs(vec2f(flank-.098,station-2.959));
  let door=max(max(latch.x-.317,latch.y-.256),(.707*(latch.x+latch.y-.51)));
  let hatch=1.-smoothstep(-aa,aa,door);
  let channel=abs(fract(uv.x*8.+.5)-.5)*.523;
  let hoop=abs(station-1.367);
  let face=min(min(channel,hoop),min(abs(door),abs(station-3.258)));
  let reveal=(1.-smoothstep(.009-aa,.009+aa,face))*min(1.,.009/aa);
  let screw=length(vec2f(channel-.038,(fract(uv.y*29.)-.5)*.157));
  let bolt=(1.-smoothstep(.011-aa,.011+aa,screw))*min(1.,.01/aa);
  s.albedo=mix(s.albedo,vec3f(.124,.144,.156),bolt);
  s.albedo*=1.-.618*reveal;
  s.albedo=mix(s.albedo,vec3f(.152,.171,.184),.45*hatch);
  s.roughness+=.085*reveal+.064*hatch;
  let slot=abs(fract(station*16.)-.5)*.0625;
  let louvers=(1.-smoothstep(.014-aa,.014+aa,slot))*min(1.,.014/aa);
  let vent=1.-smoothstep(-aa,aa,max(latch.x-.242,latch.y-.187));
  s.albedo*=1.-.821*louvers*vent;
  exposureEdge=1.-smoothstep(.008,.036,face);
`;
