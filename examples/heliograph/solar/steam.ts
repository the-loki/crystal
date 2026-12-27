import { box, transform, type Vec3 } from "@crystal/geometry";
import { towers } from "./cooling.ts";
import { origin, ramp, type Site, type Update, zero } from "./frame.ts";

const size: Vec3 = [176, 176, 140];
export function steam(site: Site): Update {
  const mesh = box(size, (_, __, [x, y, z]) => [
    x / size[0] + 0.5,
    y / size[1] + 0.5,
    z / size[2] + 0.5,
  ]);
  const models = towers.map(([x, z, s]) => {
    const foot = 107 * s;
    return transform(
      [origin[0] + x + 18 * s, 180 + foot + 0.5 * s * size[1], origin[2] + z],
      zero,
      s,
    );
  });
  const plume = site.add(mesh, models, 1408);
  plume.transparent = true;
  plume.castShadow = false;
  for (const [i, item] of plume.instances.entries()) item.roughness = towers[i][2];
  let last = NaN;
  return (_, __, active, eclipse) => {
    const pressure = 0.143 + 0.93 * ramp(active, 0.11, 0.87) * (1 - 0.35 * eclipse);
    if (pressure === last) return;
    for (const item of plume.instances) item.parameter = pressure;
    plume.revision++;
    last = pressure;
  };
}

// Integrate in the local volume. UVW, scale and load use the mesh colour,
// roughness and emission channels in this material only.
export const steamSurfaceWGSL = /* wgsl */ `
if(materialVariant()==1408u){
 let dims=vec3f(${size.join(",")});
 let face=f.color.rgb*dims;
 let scale=f.material.x;
 let eye=frame.eye.xyz-f.world;
 let dir=-unit(eye);
 let camera=face+eye/scale;
 let inside=all(camera>=vec3f(0.)) && all(camera<=dims);
 if(!inside && dot(dir,f.normal)>0.){discard;}
 let start=select(face,camera,inside);
 let r=select(dir,vec3f(.00001),abs(dir)<vec3f(.00001));
 let exit=(select(vec3f(0.),dims,r>vec3f(0.))-start)/r;
 let distance=max(0.,min(exit.x,min(exit.y,exit.z)));
 let anchor=f.world-(face-.5*dims)*scale;
 let offset=hash(floor(anchor.xz+.351))*84.;
 let flow=offset+time*6.033;
 let steps=select(11,6,length(eye)>1250.);
 let stride=distance/f32(steps);
 var haze=0.;
 for(var i=0;i<steps;i++){
   let q=start+dir*(stride*(f32(i)+.5));
   let t=q.y/dims.y;
   let rise=q.y-flow;
   let bend=vec2f(47.*t*t+5.*sin(rise*.071),9.*t-4.*sin(rise*.117));
   let v=q.xz-vec2f(70.)-bend;
   let radius=16.2+32.*t;
   let motion=noise(vec2f(.061*v.x-.021*v.y,.046*rise));
   let drift=noise(vec2f(.119*v.y+.036*v.x,.088*rise+motion*.813));
   let wisps=noise(v*.179+vec2f(motion,rise*.089)+drift*.73);
   let radial=length(v)/radius;
   let density=smoothstep(.07,.93,1.-radial*.73+(motion+drift-1.)*.551+(wisps-.5)*.279);
   haze+=density*smoothstep(.004,.079,t)*(1.-smoothstep(.17,.99,t));
 }
 let scatter=1.-exp(-haze*stride*.0112*f.parameter);
 let glow=pow(saturate(dot(dir,normalize(frame.sun.xyz))),6.);
 s.emission=vec3f(.136,.203,.288)+frame.radiance.rgb*vec3f(.106,.134,.179)*(.919+.483*glow);
 s.albedo=vec3f(0.);
 s.metallic=1.;
 s.roughness=1.;
 s.opacity=scatter;
}
`;
