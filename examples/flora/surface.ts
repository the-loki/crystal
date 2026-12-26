export const floraSurfaceWGSL = /* wgsl */ `
if(materialVariant()>=500u && materialVariant()<550u){
  let floraId=materialVariant();
  let section=floor(uv*4.);
  if(section.x==0. && section.y==0.){
    let wood=vec2f(f.world.x*.816+f.world.z*.58,f.world.y);
    let whorl=noise(wood*vec2f(4.,1.8));
    let grainUV=wood*vec2f(29.,6.)+vec2f(whorl*4.1,noise(p*13.)*.48);
    // Estimate a pixel footprint from the normalized stem UVs. Fade fine
    // noise into the resolved grooves, retaining bark contrast at distance.
    let footprint=max(uvWidth.x*2.4,uvWidth.y*21.);
    let groove=mix(noise(grainUV),.5,smoothstep(.009,.041,footprint));
    let grain=mix(noise(grainUV*vec2f(3.7,2.3)+groove*1.6),.5+(groove-.5)*.47,smoothstep(.0038,.014,footprint));
    let grit=mix(noise(grainUV*vec2f(8.,11.)),.5+(groove-.5)*.68,smoothstep(.0018,.0079,footprint));
    let pore=groove*.51+grain*.33+grit*.16;
    let split=smoothstep(.18,.41,pore);
    let plate=mix(vec3f(.28,.21,.15),vec3f(1.18,1.11,1.02),split);
    let ring=sin(wood.y*69.+whorl*2.8+grit*.61)*(1.-smoothstep(.025,.079,uvWidth.y*27.));
    let shade=select(.31+.36*whorl+.75*pore,.35+.2*ring+.27*grain+.4*grit,floraId==502u);
    s.albedo*=plate*shade;
    if(floraId==506u){
       let humid=noise(p*1.24)+.26*noise(wood*4.4);
       let moss=smoothstep(.56,.93,humid+grit*.36-s.occlusion*.26);
       s.albedo=mix(s.albedo,vec3f(.064,.108,.018)*(.55+1.5*grit),moss*.84);
       let lichen=smoothstep(.77,.855,.58*grain+.29*noise(p*34.)+.17*whorl);
       s.albedo=mix(s.albedo,vec3f(.29,.323,.211),lichen*.8);
    }
    s.normal=unit(s.normal+vec3f(grain-.5,grit-.5,groove-.5)*.46);
    s.roughness=.91;
  }else{
    let view=unit(frame.eye.xyz-f.world);
    let sun=unit(frame.sun.xyz);
    let shade=saturate(s.occlusion);
    let radial=dot(s.normal,view);
    let smoothLeaf=floraId==506u||floraId==508u||floraId==507u;
    let tint=noise(f.world.xz*4.8+f.world.yy*3.);
    let vein=sin(uv.x*25.13274)*(1.-smoothstep(.037,.155,uvWidth.x));
    let mottling=noise(p*33.);
    let sheen=sin((f.world.x+f.world.y*.22)*49.+f.world.z*29.);
    let waver=vec3f(vein+tint-.5,sheen,albedoSample.r-.5);
    s.normal=unit(s.normal+view*max(.036,-radial+.13)+waver*.104+vec3f(0.,.048,0.));
    s.albedo*=mix(vec3f(.645,.719,.722),vec3f(1.27,1.15,.99),tint*.66+.34*mottling);
    let forward=pow(max(0.,dot(-view,sun)),3.);
    let light=saturate(-dot(s.normal,sun))*.36+forward*.64;
    s.emission+=s.albedo*frame.radiance.rgb*vec3f(1.25,1.,.48)*light*(.08+.055*shade)*shade*shade;
    s.roughness=select(.74,.51,smoothLeaf)+.158*(tint-.5);
  }
}`;
