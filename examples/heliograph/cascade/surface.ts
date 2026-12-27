import { current } from "./current.ts";
import { mineral } from "./mineral.ts";
import { opal } from "./opal.ts";
import { poolLight } from "./pool.ts";
import { drift } from "./shore.ts";
export const cascadeSurfaceWGSL = /* wgsl */ `
{
 let kind=materialVariant();
 ${poolLight}
 ${drift}
 ${opal}
 ${current}
 ${mineral}
 if(kind==2304u){
    let view=unit(frame.eye.xyz-f.world);
    let normal=select(s.normal,-s.normal,dot(s.normal,view)<0.);
    let rim=pow(1.-saturate(dot(normal,view)),2.);
    let detail=1.-smoothstep(.039,.274,max(uvWidth.x,uvWidth.y));
    let vein=(1.-smoothstep(.011,.11,abs(uv.x-.5)))*detail;
    let frond=worldNoise(uv*vec2f(17.,4.)+p*.36);
    let leaf=base*(.819+.27*frond+.159*vein);
    let back=saturate(-dot(normal,frame.sun.xyz));
    s.normal=unit(normal+vec3f(0.,.46,0.));
    s.albedo=leaf;
    s.emission=leaf*(.047*frame.radiance.rgb*back+.108*rim*saturate(frame.radiance.g*.42));
    s.roughness=.65+.19*frond;
    s.metallic=0.;
    return s;
 }
 if(kind==2301u){
    let phase=f.color.a;
    let style=u32(round(f.color.b));
    let haze=style==2u;
    let splash=style==1u;
    let local=uv;
    if(dot(local,local)>.945){discard;}
    let spread=local*select(vec2f(3.1,3.5),vec2f(1.45),haze)+vec2f(f.color.g,fract(f.color.g*31.417))*71.+phase*vec2f(-1.1,2.);
    let puff=worldNoise(spread);
    let twist=worldNoise(spread*2.49+puff*1.22);
    let detail=worldNoise(spread*6.51+twist*1.63);
    let lace=worldNoise(spread*18.71+2.12*detail);
    let grain=1.-smoothstep(.006,.032,max(uvWidth.x,uvWidth.y));
    let cloud=.45*puff+.39*twist+.27*detail+grain*.29*(lace-.5);
    let envelope=1.-smoothstep(.06,.955,dot(local,local));
    let cloudOpacity=.64*smoothstep(.02,.846,cloud);
    let foam=smoothstep(.254,.796,cloud+.34*grain*(lace-.5));
    let cover=select(select(smoothstep(.437,.884,cloud),foam,splash),cloudOpacity,haze);
    s.occlusion=1.;
    s.opacity=.872*f.color.r*cover*envelope;
    if(haze){s.opacity*=smoothstep(.03,2.81,f.world.y+.76);}
    if(splash){s.opacity*=1.-smoothstep(.34,.98,-local.y);}
    if(s.opacity<.007){discard;}
    s.albedo=vec3f(.739,.824,.86)*(.69+.4*cloud)*select(1.,.84,haze);
    s.normal=unit(mix(unit(frame.eye.xyz-f.world),vec3f(0.,1.,0.),.29)+.3*vec3f(puff-.5,twist-.5,detail-.5));
    // Sunlight scattered back by suspended droplets has its red peak at
    // the outside of the primary bow. The same moving spray controls cover.
    if(haze || splash){
      let light=unit(frame.sun.xyz);
      let cosine=dot(unit(frame.eye.xyz-f.world),light);
      let energy=smoothstep(.32,2.46,frame.radiance.g)*smoothstep(.061,.31,light.y);
      let shift=(cosine-vec3f(.7431,.7534,.7650))/.0096;
      let peak=exp2(-shift*shift);
      s.albedo*=1.+energy*select(.261,.546,haze)*(peak-.21*(peak.r+peak.g+peak.b));
    }
    s.roughness=.92;
    s.emission=s.albedo*vec3f(.036,.048,.072)*saturate(frame.radiance.g*.32);
    return s;
 }
 if(kind==2300u){
    let span=base.r*24.;
    let fall=uv.y;
    let age=fall*base.g*12.;
    let passage=age-time;
    let across=(uv.x-.5)*span+base.b*77.;
    let pixel=max(uvWidth.x*span,uvWidth.y*base.g*62.);
    let detailed=1.-smoothstep(.012,.071,pixel);
    let wide=1.-smoothstep(.07,.45,pixel);
    let air=smoothstep(.07,.99,fall);
    let surge=worldNoise(vec2f(across*.23,passage*2.41));
    let rollers=worldNoise(vec2f(across*.94,passage*4.21)+surge*.81);
    let churn=worldNoise(vec2f(across*2.41,passage*7.29)+rollers*.95);
    let spray=worldNoise(vec2f(across*6.39,passage*12.1)+surge*1.74+churn*1.39);
    let lace=worldNoise(vec2f(across*18.4,passage*21.6+churn)+rollers*3.41+spray);
    let flakes=(spray-.5)*wide+(lace-.5)*detailed*.81;
    let core=abs(uv.x-.5)*2.;
    let billow=.27*(surge-.5)+.57*(rollers-.5)+.36*(churn-.5)+.21*flakes;
    let feather=.078+air*.38;
    let fringe=smoothstep(.645,.999,core);
    let edge=core+billow*(.54+air*1.27);
    let cut=1.-smoothstep(.68-feather,.86+feather*.41,edge);
    let density=.42*rollers+.46*churn+.18*surge+.4*flakes;
    let grit=worldNoise(vec2f(across*4.18,f.world.y*1.47+time*12.34)+spray*2.+churn*1.14);
    let beads=worldNoise(vec2f(across*14.67,f.world.y*4.7+time*19.21)+grit*2.1);
    let eddies=wide*(grit-.5)+detailed*(beads-.5);
    let breakup=air*(.28+.58*fall);
    let mass=smoothstep(.072,.913,density+.61*(1.-air)+breakup*.76*eddies);
    let impact=1.-smoothstep(.974,1.,fall);
    s.opacity=saturate((1.-fringe)*cut*mass*(1.18-.31*air)*(.38+.62*impact));
    if(s.opacity<.009){discard;}
    let aerated=smoothstep(.21,.99,.41*rollers+.42*churn+.36*air+.15*core+.17*flakes);
    let hue=mix(vec3f(.036,.139,.156),vec3f(.582,.73,.767),saturate(aerated+.63*breakup*eddies));
    s.albedo=hue*max(.23,.927+.41*billow+.27*flakes+.25*breakup*eddies);
    s.roughness=.34+.42*aerated;
    s.metallic=.02;
    let acrossWind=vec3f(rollers-.5,flakes,churn-.5);
    let normal=unit(s.normal+(.19+.41*air)*acrossWind);
    s.normal=select(normal,-normal,dot(normal,frame.eye.xyz-f.world)<0.);
    s.emission=s.albedo*vec3f(.026,.036,.061)*saturate(frame.radiance.g*.32);
    return s;
 }
}`;
