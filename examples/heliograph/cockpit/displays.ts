import type { SurfaceProgram } from "@crystal/renderer";
import { approachWGSL } from "./approach.ts";
import { dialWGSL } from "./dial.ts";
import { primaryWGSL } from "./primary.ts";
import { vectors } from "./vectors.ts";

export const displays: SurfaceProgram = () => ({
  functions: vectors + primaryWGSL + dialWGSL + approachWGSL,
  body: /*wgsl*/ `
 let px=max(.38,max(uvWidth.x*684.,uvWidth.y*218.));
 var color:vec3f;
 if(materialVariant()==2410u){
  color=hrPrimary(uv,f.color.rgb,f.material.xy*4.-2.,px);
 } else if(materialVariant()==2413u){
 color=hrApproach(uv,f.color.rgb,f.material.xy,max(uvWidth.x*469.,uvWidth.y*253.));
 } else {
  let point=(uv-.5)*188.;
  let pixel=max(.38,max(uvWidth.x,uvWidth.y)*188.);
  if(materialVariant()==2411u){
   color=hrTorque(point,f.color.rgb,f.material.x,pixel);
  }else{
   color=hrBearing(point,f.color.rgb,f.material.x,pixel);
  }
 }
 s.albedo=vec3f(.002,.004,.0045);
 s.roughness=.43;
 s.metallic=.925;
 s.occlusion=1.;
 s.emission=color*f.material.z;
 `,
});
