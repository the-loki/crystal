import { transform, type Vec2 } from "@crystal/geometry";
import type { Instance } from "@crystal/renderer";
import { sun } from "../atmosphere.ts";

// The basin keeps one solar direction during the eclipse. Project the two
// articulated tips into a tight quad instead of redrawing a shadow page.
export function silhouette(
  models: Float32Array[],
  yaw: number,
  distance: number,
  result: Instance,
) {
  const body = models[0],
    height = body[13];
  if (height >= 5.8 || distance >= 130) return false;
  const opacity = Math.min(1, (5.8 - height) / 3.8, (130 - distance) / 36);
  const sx = -sun[0] / sun[1],
    sz = -sun[2] / sun[1];
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  function tip(m: Float32Array, side: number): Vec2 {
    const dy = m[13] + side * 0.704 * m[1] - height;
    const x = m[12] + side * 0.704 * m[0] - body[12] + sx * dy;
    const z = m[14] + side * 0.704 * m[2] - body[14] + sz * dy;
    return [c * x - s * z, s * x + c * z];
  }
  const [ax, az] = tip(models[3], -1),
    [bx, bz] = tip(models[4], 1);
  const width = 2 * (0.5 + Math.max(1.2, Math.abs(ax), Math.abs(az), Math.abs(bx), Math.abs(bz)));
  result.model = transform(
    [body[12] + sx * height, 0.012, body[14] + sz * height],
    [0, yaw, 0],
    [width, 1, width],
  );
  result.tint = [opacity, 0.5 + ax / width, 0.5 + az / width];
  result.roughness = 0.5 + bx / width;
  result.metallic = 0.5 + bz / width;
  result.emissive = width;
  return true;
}

export const silhouetteLight = /* wgsl */ `
 if(kind==1513u){
   let p=(uv-.5)*vec2f(1.,-1.)*f.material.z;
   let a=(f.color.gb-.5)*f.material.z;
   let b=(f.material.xy-.5)*f.material.z;
   let left=p-a*saturate(dot(p,a)/max(.01,dot(a,a)));
   let right=p-b*saturate(dot(p,b)/max(.01,dot(b,b)));
   let penumbra=.09+.21*(1.-f.color.r);
   let wings=1.-smoothstep(.046,.21+penumbra,min(length(left),length(right)));
   let body=1.-smoothstep(.047,.23+penumbra,length(p*vec2f(1.,.458)));
   let alignment=dot(frame.sun.xyz,normalize(vec3f(${sun.join(",")})));
   let daylight=smoothstep(.997,.9999,alignment)*smoothstep(.024,1.23,frame.radiance.g);
   s.opacity=daylight*f.color.r*max(.38*body,.29*wings);
   if(s.opacity<.003){discard;}
   s.albedo=vec3f(0.);
   s.metallic=1.;
   s.roughness=1.;
   s.emission=vec3f(0.);
   s.occlusion=0.;
   return s;
 }
`;
