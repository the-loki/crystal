export const gorgeSurfaceWGSL = /* wgsl */ `
if(materialVariant()==1700u){
 let code=round(f.color.a*10.);
 let wear=worldNoise(p*.173);
 let speck=worldNoise(p*3.76);
 s.albedo*=.796+.26*wear+.095*speck;
 s.roughness=.45+.24*wear;
 s.metallic=.14;
 s.occlusion=.947;
 if(code==6.){
  let pour=vec2f(dot(f.world.xz,vec2f(.147,.11)),f.world.y*.164);
  let seam=abs(fract(pour.y)-.5);
  let streak=worldNoise(pour*vec2f(3.88,.19)+.12*wear);
  let width=max(length(worldDx),length(worldDy))*.164;
  s.albedo*=.53+.52*streak+.21*wear-.2*(1.-smoothstep(.008,.016+width,seam))/(1.+120.*width);
  s.roughness=.87;
  s.metallic=.04;
 }
 if(code==8.||code==9.){
  s.roughness=.285+.19*wear;
  s.metallic=select(.78,.29,code==9.);
  s.coat=.19;
  s.coatRoughness=.27;
 }
 if(code==4.){
  let cell=vec2f(dot(f.world.xz,vec2f(.351,.267)),f.world.y*.376);
  let lit=hash(floor(cell));
  s.albedo*=.49;
  s.roughness=.16;
  s.metallic=.67;
  s.emission=vec3f(.91,.61,.36)*(.19+.44*lit);
 }
 if(code==5.){s.emission=f.color.rgb*2.54;}
 return s;
}
`;
