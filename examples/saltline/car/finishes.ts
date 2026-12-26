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
      let foot=max(length(uvWidth),.00001);
      let grain=1.-smoothstep(.00063,.0024,foot);
      let fleck=(noise(uv*534.)-.5)*grain;
      let pearl=(noise(uv*113.)-.5)*(1.-smoothstep(.002,.009,foot));
      let edge=grazing*grazing;
      s.albedo=mix(s.albedo,s.albedo*vec3f(1.09,.52,.39),grazing*.77);
      s.albedo*=.93+.12*fleck+.041*pearl;
      s.metallic+=.14+.1*fleck;
      s.roughness+=.058*fleck+.03*pearl-.037*grazing;
      s.coatRoughness+=.052*edge+.021*pearl;
      s.albedo+=vec3f(.09,.115,.136)*edge*edge*edge;
      // UV islands on the shell keep the vinyl flush to the same curved
      // triangle as the lacquer. Use the footprint of each stripe at distance.
      if(uv.y>3.){
        let rival=uv.x>8.;
        let z=uv.x-select(5.,12.,rival);
        let ink=vec3f(.007,.014,.022);
        let ivory=vec3f(.996,.771,.379);
        let warm=base.r>base.b;
        let accent=select(ivory,select(vec3f(.776,.856,.875),vec3f(1.,.227,.048),warm),rival);
        let w=foot*.49;
        if(uv.y>6.){
          let x=uv.y-8.;
          let bonnet=smoothstep(.914,1.061,z)*(1.-smoothstep(2.143,2.168,z));
          let lateral=x-select(.167-.073*(z-1.),select(.084,.385,warm),rival);
          let stripe=select(abs(lateral)-.009,abs(lateral)-.052,rival);
          let line=bonnet*(1.-smoothstep(-w,w,stripe));
          let key=bonnet*(smoothstep(-w,w,stripe-.018)-smoothstep(-w,w,stripe-.024));
          s.albedo=mix(s.albedo,ink,line);
          s.albedo=mix(s.albedo,accent,key);
          if(rival){
            let fender=abs(x-.707-.232*(z+2.1));
            let rear=(1.-smoothstep(-1.693,-1.476,z))*(1.-smoothstep(.062-w,.062+w,fender));
            s.albedo=mix(s.albedo,select(accent,ink,warm),rear);
          }
        }else{
          let y=uv.y-4.;
          let xx=z-.245-(y-.435)*.27;
          let margin=abs(xx)-.24;
          let band=max(max(abs(y-.433)-.149,margin),margin+abs(y-.433)-.121);
          let number=1.-smoothstep(-w,w,band);
          let rule=smoothstep(-w,w,band-.013)-smoothstep(-w,w,band-.019);
          let angle=abs(y-.32-.065*z);
          let low=1.-smoothstep(-w,w,angle-.027);
          let border=smoothstep(-w,w,angle-.039)-smoothstep(-w,w,angle-.049);
          let section=1.-smoothstep(.708,.759,abs(z));
          s.albedo=mix(s.albedo,ink,select(number,low*section,rival));
          s.albedo=mix(s.albedo,accent,select(rule,border*section,rival));
        }
      }
    }
    if(carId==301u){
      let weave=(uv.x+uv.y)*135.;
      let warp=(uv.x-uv.y)*135.;
      let fiber=cos(weave)*cos(warp)*(1.-smoothstep(.008,.023,length(uvWidth)));
      s.albedo*=1.+.29*fiber;
      s.roughness+=.061*fiber;
    }
    if(carId==305u){
      s.opacity=mix(s.opacity,.91,pow(grazing,2.));
      s.roughness+=.034*grazing;
    }
    if(carId==308u){s.emission=vec3f(.572,.091,.026)*f.material.z;}
    if(carId==309u){
      if(uv.y>3.){
        let axial=abs(uv.y-4.);
        let shoulder=smoothstep(.022,.028,axial)*(1.-smoothstep(.09,.113,axial));
        let groove=abs(fract(uv.x*48.-axial*6.9)-.5);
        let width=uvWidth.x*23.+uvWidth.y*3.5;
        let seal=1.-smoothstep(.067-width,.067+width+.0001,groove);
        let siping=shoulder*seal*(1.-smoothstep(.23,.53,width));
        let grip=(noise(uv*vec2f(374.,206.))-.5)*(1.-smoothstep(.003,.012,length(uvWidth)));
        s.albedo*=1.+grip*.29-.69*siping;
        s.roughness+=.079*grip+.145*siping-.114*shoulder;
      }
    }
    return s;
  }
}
`;
