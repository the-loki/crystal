import { wetFlight } from "../weather/wet.ts";
import { engraving } from "./engraving.ts";
import { fuselage, underside } from "./hull.ts";
import { coating, nacelle, rudder, wingPanels } from "./panels.ts";
export const finish = {
  hull: [1200, 0.295, 0.16, 0],
  wing: [1201, 0.313, 0.14, 0],
  ceramic: [1202, 0.317, 0.15, 0],
  graphite: [1203, 0.381, 0.37, 0],
  alloy: [1204, 0.26, 0.81, 0],
  visor: [1205, 0.1, 0.44, 0],
  light: [1206, 0.224, 0.21, 2.38],
  core: [1207, 0.318, 0.27, 0.3],
  pod: [1208, 0.327, 0.19, 0],
  fin: [1209, 0.329, 0.14, 0],
  optic: [1210, 0.079, 0.59, 0],
  belly: [1211, 0.463, 0.37, 0],
  beacon: [1212, 0.219, 0.143, 0.35],
  petal: [1213, 0.266, 0.78, 0],
} as const;
export type Kind = keyof typeof finish;

export const craftSurfaceWGSL = /* wgsl */ `
{
 let id=materialVariant();
 if(id>=1200u&&id<1250u){
   var exposureEdge=0.;
   let orange=vec3f(.95,.069,.009);
   let dark=vec3f(.023,.034,.041);
   let edge=max(.0001,uvWidth.x+uvWidth.y);
   if(id<=1202u||id==1208u||id==1209u){s.coat=.44;s.coatRoughness=.196;}
   if(id==1200u){
     ${fuselage}
   }
   if(id==1211u){
     ${underside}
   }
   if(id==1201u){
     ${wingPanels}
   }
   if(id==1205u||id==1210u){
     let nv=abs(dot(s.normal,unit(frame.eye.xyz-f.world)));
     let glancing=1.-saturate(nv);
     s.coat=.89;s.coatRoughness=.077;
     if(id==1205u){
       s.opacity=mix(s.opacity,.92,pow(glancing,3.4));
       s.albedo+=vec3f(.027,.08,.096)*glancing;
     }else{
       let radius=cos(3.14159*(uv.y-.5));
       let aperture=smoothstep(.35,.411,radius);
       let rings=.53+.47*cos(86.*radius);
       let flare=.5+.5*sin(glancing*13.+radius*4.);
       let inner=mix(vec3f(.017,.21,.245),vec3f(.166,.073,.291),flare);
       s.albedo=mix(vec3f(.004,.006,.015),inner*(.53+.4*rings),aperture);
       s.emission+=.21*s.albedo;
     }
   }
   if(id==1208u){
     ${nacelle}
   }
   if(id==1209u){
     ${rudder}
   }
   if(id==1213u){
     let hot=pow(uv.y,6.)*(.91-.51*abs(uv.x-.5));
     let oxide=pow(uv.y,3.);
     s.emission=vec3f(.078,.553,.784)*f.material.z*hot;
     s.albedo*=mix(vec3f(1.),vec3f(.881,.935,1.13),oxide);
   }
   ${coating}
   ${engraving}
   ${wetFlight}
   return s;
 }
}
`;
