import { breakers } from "./breakers.ts";

/** Add after worldNoiseWGSL. Uses metres in the horizontal XZ plane, and seconds. */
export const waterWGSL: string = /* wgsl */ `
// Four deep-water gravity waves. Keep the normal's lost variance for GGX.
fn waterBand(q:vec2f,dx:vec2f,dy:vec2f,t:f32,kx:vec4f,kz:vec4f,steep:vec4f,shift:vec4f)->vec4f{
 let k=sqrt(kx*kx+kz*kz);
 let phase=q.x*kx+q.y*kz+shift-t*sqrt(9.81*k);
 let x=dx.x*kx+dx.y*kz;
 let y=dy.x*kx+dy.y*kz;
 let visibility=1.-smoothstep(vec4f(.34),vec4f(2.72),sqrt(x*x+y*y));
 let amount=steep*visibility/k;
 let wave=sin(phase);
 let height=amount*(wave+.185*visibility*(wave*wave-.5));
 let slope=cos(phase)*amount*(1.+.37*visibility*wave);
 let variance=.5*dot(steep*steep,1.-visibility*visibility);
 return vec4f(dot(slope,kx),dot(slope,kz),dot(height,vec4f(1.)),variance);
}

// Let local gusts turn short waves and disturb the regular swell.
fn waterRipples(q:vec2f,t:f32,pixel:f32,drift:f32,stream:f32)->vec3f{
 let keep=1.-smoothstep(vec3f(.13,.051,.009),vec3f(.96,.28,.078),vec3f(pixel));
 let lost=dot(1.-keep*keep,vec3f(.00022,.00019,.000082));
 if(pixel>=.96){return vec3f(0.,0.,lost);}
 let turn=mat2x2f(.82,-.5724,.5724,.82)*q;
 let crest=worldNoise(q*vec2f(.82,.61)-vec2f(.84,.19)*t+vec2f(drift,stream));
 let flank=worldNoise(turn*vec2f(.68,1.02)-vec2f(.33,-.72)*t+vec2f(stream,drift));
 var slope=(vec2f(crest,flank)-.5)*vec2f(.073,.043)*keep.x;
 if(pixel<.28){
   let ruffle=worldNoise(q*vec2f(2.82,1.63)-vec2f(1.35,-.54)*t+vec2f(crest,flank));
   let eddy=worldNoise(turn*vec2f(2.16,3.54)-vec2f(1.21,.78)*t+vec2f(flank,crest));
   slope+=(vec2f(ruffle,eddy)-.5)*vec2f(.064,.052)*keep.y;
   if(pixel<.078){
     let peak=worldNoise(q*vec2f(10.7,5.9)-vec2f(2.82,.38)*t+vec2f(ruffle,eddy));
     let edge=worldNoise(turn*vec2f(6.31,9.53)-vec2f(1.78,2.57)*t+vec2f(eddy,ruffle));
     slope+=(vec2f(peak,edge)-.5)*vec2f(.041,.031)*keep.z;
   }
 }
 return vec3f(slope,lost);
}

// Wind length is normalized. Return height gradient in xy, height in z,
// perceptual roughness in w. Use the same derivatives as the shaded position.
fn waterWaves(p:vec2f,dx:vec2f,dy:vec2f,t:f32,wind:vec2f)->vec4f{
 let power=length(wind);
 let direction=select(vec2f(1.,0.),wind/max(.0001,power),power>.0001);
 let basis=mat2x2f(direction,vec2f(-direction.y,direction.x));
 let q=p*basis;
 let x=dx*basis;
 let y=dy*basis;
 let gust=worldNoise(q*vec2f(.022,.043)-vec2f(.12,.013)*t);
 let stream=worldNoise(q*vec2f(.082,.115)-vec2f(.167,-.043)*t);
 let drift=worldNoise(q*vec2f(.26,.18)-t*vec2f(.42,.11)+vec2f(gust,stream));
 let strength=(.16+1.36*sqrt(saturate(power)))*(.61+.78*gust);
 let swell=waterBand(q+vec2f(stream*3.7,gust*6.),x,y,t,vec4f(.251,.43,.84,1.19),vec4f(.08,-.151,.34,-.81),
    vec4f(.013,.016,.012,.013),gust*vec4f(2.7,-1.7,3.2,-2.4));
 let chop=waterBand(q+vec2f(drift*.93+stream*2.6,stream*1.78-drift*1.45),x,y,t,
    vec4f(1.94,2.82,3.42,5.01),vec4f(-.91,1.35,-2.01,2.9),
    vec4f(.013,.011,.009,.008),stream*vec4f(-3.5,2.3,4.2,-5.1)+gust);
 let waves=swell+chop;
 let grain=waterRipples(q,t,max(length(dx),length(dy)),drift,stream);
 let slope=waves.xy+grain.xy;
 let base=.135+.019*strength;
 let variance=(waves.w+grain.z)*strength*strength;
 let roughness=sqrt(sqrt(base*base*base*base+.94*variance));
 return vec4f(basis*slope*strength,waves.z*strength,roughness);
}
${breakers}`;

export { rainRipplesWGSL } from "./rain.ts";
