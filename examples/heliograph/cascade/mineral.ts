export const mineral = /* wgsl */ `
 if(kind==2303u||(kind>=2308u&&kind<=2312u)){
    let normal=s.normal;
    let footprint=max(length(worldDx),length(worldDy));
    let micro=1.-smoothstep(.019,.127,footprint);
    let medium=1.-smoothstep(.17,.98,footprint);
    let up=normal.y;
    let apron=kind==2308u;
    let beach=kind==2309u;
    let side=f.world.x+.641*f.world.z;
    let q=vec2f(side-.076*f.world.y,f.world.y+.14*f.world.z);
    let crust=mix(q,p,smoothstep(.52,.94,abs(normal.y)));
    let w=vec2f(side,f.world.y+.03*f.world.x);
    let fold=worldNoise(w*.091);
    let seams=worldNoise(w*vec2f(.41,.9)+fold*1.4);
    let fleck=worldNoise(crust*1.36+seams*1.45);
    let hole=worldNoise(crust*6.87+vec2f(fleck,seams));
    let grit=worldNoise(crust*28.2+hole*3.14);
    let pores=(hole-.5)*medium+(grit-.5)*micro;
    let rain=worldNoise(w*vec2f(.19,.016)+fold*.31);
    let face=worldNoise(w*vec2f(1.29,.26)+1.27*fold);
    let channel=saturate(1.37+1.01*(rain-.5)-abs(uv.x-.5)*2.91);
    if(apron){
      let cross=smoothstep(.01,.195,min(uv.x,1.-uv.x)+.096*(rain-.67));
      let rise=smoothstep(.007,.057,min(uv.y,1.-uv.y));
      s.opacity=cross*rise*mix(.29,.943,smoothstep(.13,.61,channel+.17*fleck+.118*pores));
      if(s.opacity<.017){discard;}
    }
    let slope=select(f.material.x,channel*.94,apron);
    let mineral=sin(f.world.y*2.31+2.72*seams+4.4*fold+1.1*fleck);
    let bands=.32*mineral+.28*sin(f.world.y*.91+6.1*fold)+.27*pores;
    let oxide=f.material.y*.47+.31*seams+.39*fold;
    let stone=mix(vec3f(.147,.092,.069),vec3f(.431,.205,.104),oxide);
    let cap=smoothstep(.27,.95,up*.62+.34*fleck+.14*pores);
    let stream=1.-smoothstep(-.16,1.11,f.world.y+.42*fleck);
    let wet=max(stream,smoothstep(.29,.92,slope+.49*(face-.5)+.18*pores));
    let salt=smoothstep(.56,.876,.38*face+.38*seams+.34*cap+.08*bands+.09*pores);
    let tufa=mix(stone,vec3f(.664,.531,.357),salt);
    let sediment=mix(tufa,vec3f(.561,.445,.314),.42*cap);
    let algae=smoothstep(.59,.86,.43*cap+.38*seams+.277*fleck+.16*pores)*wet;
    let ore=mix(sediment,vec3f(.107,.139,.046),algae*.82);
    let fluting=smoothstep(.6,.92,.47*face+.48*rain+.24*seams);
    let calcium=select(.09,.78*channel,apron)*fluting;
    let layer=mix(ore,vec3f(.763,.645,.452),calcium);
    let chip=worldNoise(crust*15.74+seams);
    let rough=(.78+.43*bands+.53*pores+.28*fleck+.36*(chip-.5));
    s.albedo=base*layer*rough*(1.-.561*wet)*select(.637,1.,apron);
    if(kind==2310u){
       let patina=1.-smoothstep(4.41,13.,f.world.y+2.34*fold+1.47*fleck+1.21*seams);
       let marks=smoothstep(.12,.39,abs(.37*bands+.58*hole+.18*seams-.33));
       let slate=mix(vec3f(.257,.138,.09),vec3f(.548,.424,.341),rain);
       let grain=1.+.38*pores+.42*(fleck-.5)-.31*marks;
       s.albedo=mix(s.albedo*1.18,slate*grain*base*1.38,patina*.81);
       s.albedo*=1.-.63*stream;

    }
    if(kind==2311u){
       let saltCrust=mix(vec3f(.547,.366,.226),vec3f(.884,.842,.706),smoothstep(.14,.62,.47*face+.42*seams+.36*pores));
       let rim=smoothstep(.21,.63,abs(uv.x-.5)*2.);
       let substrate=mix(vec3f(.225,.178,.093),vec3f(.461,.387,.259),fleck);
       let bed=mix(substrate,saltCrust,smoothstep(.04,.967,f.material.y+.14*rain-.18*rim));
       s.albedo=base*bed*(.73+.27*rim+.12*seams+.28*pores+.17*bands);
    }
    if(kind==2312u){
       let bone=mix(vec3f(.407,.228,.117),vec3f(.926,.852,.711),.36*fold+.39*seams+.37*cap);
       let rind=.68+.34*chip+.113*pores+.17*bands;
       let crystal=mix(bone,vec3f(.879,.827,.697),smoothstep(.32,.71,hole+.13*fleck));
       s.albedo=base*crystal*rind*(1.-.51*wet);
    }
    if(beach){
      let scour=1.-smoothstep(.069,.197,f.world.y+.09*fleck);
      let sand=smoothstep(.329,.92,.37*seams+.33*face+.4*cap+.14*pores);
      let foam=mix(vec3f(.29,.202,.123),vec3f(.61,.542,.412),sand);
      s.albedo=base*mix(ore,foam,.74*sand+.31*scour)*rough*(.79-.4*wet);
    }
    s.emission=vec3f(0.);
    let cut=vec3f(.314*(fleck-.5),.384*bands,.28*(face-.5))+.373*vec3f(hole-.5,pores,grit-.5)*micro;
    s.normal=unit(normal+cut-normal*dot(cut,normal));
    s.roughness=mix(.864,.317,wet)+.117*pores;
    if(kind==2311u&&f.material.y>.7){s.roughness=.687+.14*pores;}
    s.metallic=.01;
    return s;
 }
`;
