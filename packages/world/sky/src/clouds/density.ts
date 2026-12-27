export const cloudField = /* wgsl */ `
@group(0) @binding(4) var volumes:texture_3d<f32>;
@group(0) @binding(5) var repeatNoise:sampler;

override enhancedClouds:u32=1u;
fn cloudQuality()->f32{
  if(enhancedClouds==0u){return 0.;}
  return max(weather.optics.x,weather.optics.w);
}
`;

export const cloudDensity = /* wgsl */ `
fn cloudDensity(p:vec3f,footprint:f32)->f32{
  let h=(p.y-weather.layer.x)/weather.layer.y;
  if(h<=0.||h>=1.){return 0.;}
  let lift=weather.profile.z;
  let horizontal=mix(.106,.079,lift);
  let shear=mix(.034,.018,lift)*h;
  let origin=vec3f(horizontal*p.x+shear,h*mix(.19,.17,lift),horizontal*p.z)/weather.origin.w;
  var q=origin;
  let strength=select(0.,weather.optics.w,enhancedClouds!=0u);
  if(strength>0.){q-=anvilWind(h,strength);}
  let weatherMap=textureSampleLevel(volumes,repeatNoise,vec3f(q.x*.42,.31,q.z*.42),0.);
  let coverage=weather.layer.z*1.06-.53+(weatherMap.r-.5)*.78;
  let large=textureSampleLevel(volumes,repeatNoise,q+weatherMap.agr*.105,0.);
  let base=.02+mix(.16,.125,lift)*large.a;
  let tower=smoothstep(.26,.78,.66*large.r+.34*weatherMap.r);
  let top=mix(.43+.4*large.r+.2*weatherMap.g,.34+.62*tower,lift);
  let shoulder=mix(.31,top*.65,lift);
  var shape=smoothstep(base,base+mix(.1,.056,lift),h)*(1.-smoothstep(shoulder,top,h));
  var density=.61*large.r+.35*large.g+.24*large.b+coverage*.46-.64-.32*(1.-shape);
  // Weather controls the spacing of banks. Cellular lobes are more pronounced
  // on the sunlit cap and the erosion field tears apart the base.
  let body=.52*large.r+.26*large.g+.22*large.b;
  let formation=body+coverage*.47-.54-.38*(1.-shape)+.059*tower;
  density=mix(density,formation,lift);
  if(strength>0.){
    let cell=thunderhead(h,coverage,weatherMap,large);
    shape=mix(shape,cell.x,strength);
    density=mix(density,cell.y,strength);
  }
  let feather=mix(1.,smoothstep(-.27,-.1,density),lift);
  if(density<-.17-.1*lift||shape<=0.){return 0.;}
  if(footprint<.24){
    var detail=origin;
    if(cloudQuality()>0.) {
      let excess=max(0.,horizontal*weather.layer.y-.18);
      detail.y+=(h-.38)*excess*.81*cloudQuality()/weather.origin.w;
    }
    let edge=textureSampleLevel(volumes,repeatNoise,detail*mix(2.27,3.16,lift)+large.bga*.18,0.);
    let wisps=textureSampleLevel(volumes,repeatNoise,detail*mix(6.91,9.35,lift)+edge.abr*.07,0.);
    let shapeDetail=.21*(edge.g-.5)+.18*(edge.b-.5)+.115*(edge.a-.5);
    let fine=.105*(wisps.g-.5)+.083*(wisps.b-.5);
    density+=feather*shapeDetail*(1.+.58*lift)*(1.-smoothstep(.04,.24,footprint));
    density+=feather*fine*(1.+1.06*lift)*(1.-smoothstep(.009,mix(.102,.17,lift),footprint));
    if(lift>0. && footprint<.12 && abs(density)<.19){
      let flecks=textureSampleLevel(volumes,repeatNoise,detail*21.57+wisps.agr*.072,0.);
      let fineEdge=.123*(flecks.g-.46)+.099*(flecks.b-.46)+.073*(flecks.a-.5);
      density+=lift*feather*(1.-smoothstep(.08,.19,abs(density)))*fineEdge*(1.-smoothstep(.026,.12,footprint));
    }
  }
  let width=mix(1.,.63,lift);
  return smoothstep(-.028*width-.115*footprint,.081*width+.19*footprint,density)*shape*weather.layer.w;
}
`;
