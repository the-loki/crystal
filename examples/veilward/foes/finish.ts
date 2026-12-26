export const foeSurfaceWGSL = /* wgsl */ `
if(materialVariant()>=550u && materialVariant()<600u){
 let plating=round(f.color.a*10.);
 let alarm=max(f.material.x,0.);
 let power=max(-f.material.x,0.);
 let stage=saturate(f.material.y);
 let hit=saturate(f.material.z);
 let gap=length(frame.eye.xyz-f.world);
 if(materialVariant()==552u && gap<3.14){
  // An axe can travel through the lens in a single swing. Keep its shadow and
  // fade only the part between the camera and the knight, with stable coverage.
  let threshold=fract(52.982*fract(dot(floor(f.position.xy),vec2f(.06711056,.00583715))));
  if(smoothstep(1.67,3.14,gap)<=threshold){discard;}
 }
 let close=1.-smoothstep(3.,12.,gap);
 let edge=pow(1.-abs(dot(unit(frame.eye.xyz-f.world),s.normal)),3.);
 let grain=noise(uv*vec2f(132.,88.));
 let seam=noise(uv*vec2f(19.,23.)+.72*grain);
 let speckle=noise(uv*vec2f(314.,307.));
 let ignition=mix(vec3f(1.,.056,.008),vec3f(.74,.018,1.),stage);
 let live=1.-.96*power;
 let phase=sin(time*5.31+uv.x*3.27);
 let flare=(.78+alarm*3.58+.17*phase)*live;
 s.albedo*=.71+.41*grain+.23*seam;
 s.metallic=.79;
 s.roughness=.38+.21*(grain-.46);
 s.occlusion=.8;
 s.emission=vec3f(0.);
 if(plating>9.5){
  let worn=smoothstep(.56,.79,seam+.1*grain);
  s.albedo=mix(s.albedo,s.albedo*vec3f(.31,.62,.46),worn*.68);
  s.roughness=.52+.21*grain-.23*worn;
  s.metallic=.14;
  let fissure=smoothstep(.88,.98,abs(sin(uv.x*7.+grain*2.)))*step(.646,seam);
  s.albedo*=1.-.38*fissure;
  s.emission+=ignition*fissure*flare*.113;
 }else if(plating>7.5){
  let patina=smoothstep(.62,.85,seam*.68+grain*.47);
  s.albedo=mix(s.albedo,vec3f(.024,.066,.059),patina*.61);
  s.emission+=ignition*(.07+.15*alarm)*edge*live;
  if(plating<8.5){s.metallic=.91;s.roughness-=.067;}
 }else if(plating>6.5){
  s.roughness=.68;s.metallic=.05;
  s.albedo*=.69+.41*noise(uv*vec2f(27.,290.));
 }else{
  s.roughness=.194;s.metallic=.24;s.occlusion=1.;
  let light=mix(ignition,mix(vec3f(1.,.52,.096),vec3f(.38,.78,1.),stage),select(.043,.92,plating<5.5));
  s.albedo=light*(.11+.47*live);
  s.emission=light*flare*select(1.07,1.73,plating<5.5);
 }
 let rain=fract(uv*vec2f(57.,28.))-.5;
 let wet=(1.-smoothstep(.06,.26,length(rain*vec2f(1.,.52))))*step(.79,hash(floor(uv*vec2f(57.,28.))))*close;
 let tangent=unit(cross(vec3f(.012,.997,.031),s.normal));
 s.normal=unit(s.normal+tangent*((speckle-.5)*.12+rain.x*1.38*wet)+cross(s.normal,tangent)*rain.y*wet);
 s.roughness-=.17*wet;
 let glint=edge*2.1+smoothstep(.59,.89,seam)*(.21+.49*grain);
 s.emission+=hit*vec3f(2.51,1.27,.31)*(.046+glint)+ignition*(.048*alarm*live);
}
`;
