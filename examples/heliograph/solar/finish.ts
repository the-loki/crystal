export const solarSurfaceWGSL = /* wgsl */ `
if(materialVariant()==1400u){
 let code=round(f.color.a*10.);
 let grain=noise(p*1.31);
 let wear=noise(p*.079+.28*grain);
 s.occlusion=.96;
 s.albedo*=.836+.18*wear+.082*grain;
 s.roughness=.38+grain*.081;
 s.metallic=.15;
 if(code==8.){
   s.metallic=.79;
   s.roughness=.284+.171*wear;
 }else if(code==7.){
   s.metallic=.56;
   s.roughness=.085;
   s.coat=1.;
 }else if(code==6.){
   s.roughness=.78;
   s.metallic=.03;
 }else if(code==5.){
   s.emission=f.color.rgb*(3.2+f.material.z);
 }
}
`;
