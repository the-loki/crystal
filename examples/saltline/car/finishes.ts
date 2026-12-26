export const finishes = {
  paint: [300, 0.245, 0.23, 0],
  carbon: [301, 0.38, 0.25, 0],
  trim: [302, 0.48, 0.15, 0],
  metal: [303, 0.23, 0.87, 0],
  gold: [304, 0.29, 0.78, 0],
  glass: [305, 0.098, 0.46, 0],
  rear: [306, 0.22, 0.1, 2.1],
  beam: [307, 0.21, 0.15, 3.5],
  thrust: [308, 0.38, 0.18, 0.007],
  tire: [309, 0.71, 0.01, 0],
  rim: [310, 0.23, 0.85, 0],
  brake: [311, 0.43, 0.62, 0],
  caliper: [312, 0.27, 0.44, 0],
} as const;
export type Kind = keyof typeof finishes;
export function spinning(kind: Kind) {
  return kind === "tire" || kind === "rim" || kind === "brake";
}

export const carSurfaceWGSL = /* wgsl */ `
{
  let carId=materialVariant();
  if(carId>=300u&&carId<320u) {
    let viewDirection=unit(frame.eye.xyz-f.world);
    s.normal=select(s.normal,-s.normal,dot(s.normal,viewDirection)<0.);
    let grazing=1.-saturate(dot(s.normal,viewDirection));
    if(carId==300u){
      let fleck=hash(floor(f.uv*vec2f(1024.,3200.)));
      s.albedo=mix(s.albedo,s.albedo*vec3f(1.09,.54,.44),grazing*.64);
      s.roughness+=.026*(fleck-.5)-.07*grazing;
      s.albedo+=vec3f(.1,.115,.12)*pow(grazing,5.);
    }
    if(carId==301u){
      let weave=(f.uv.x+f.uv.y)*135.;
      let warp=(f.uv.x-f.uv.y)*135.;
      let fiber=cos(weave)*cos(warp);
      s.albedo*=1.+.16*fiber;
      s.roughness+=.024*fiber;
    }
    if(carId==305u){
      s.opacity=mix(s.opacity,.91,pow(grazing,2.));
      s.roughness+=.034*grazing;
    }
    if(carId==308u){s.emission=vec3f(1.,.138,.022)*f.material.z;}
    if(carId==309u){
      s.roughness+=.08*(hash(floor(f.uv*450.))-.5);
    }
    return s;
  }
}
`;
