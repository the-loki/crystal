import { yaw } from "./yard.ts";

export const relicSurfaceWGSL = /* wgsl */ `
if(materialVariant()>=2100u&&materialVariant()<2200u){
 let tag=round(f.color.a*10.);
 let axis=vec2f(${Math.cos(yaw)},${-Math.sin(yaw)});
 let bank=vec2f(-axis.y,axis.x);
 let site=f.world.xz-vec2f(-2944.,4928.);
 let at=vec2f(dot(site,axis),dot(site,bank));
 let top=abs(s.normal.y)>.72;
 let front=abs(dot(s.normal.xz,axis))>.71;
 let tile=select(at,at.yx,front);
 let rotating=materialVariant()==2101u;
 let q=select(select(vec2f(tile.x,f.world.y),at,top),uv,rotating);
 let w=clamp(max(length(worldDx),length(worldDy))*.71,.006,12.);
 let broad=worldNoise(q*vec2f(.032,.024)+select(tile.y*.007,0.,rotating));
 let crust=worldNoise(q*.237+broad*.57);
 let detail=1.-smoothstep(.21,.89,w);
 let drip=mix(.5,worldNoise(q*vec2f(1.343,.052)+crust*.73),detail);
 let salt=mix(.5,worldNoise(q*1.437+crust*2.31),detail);
 let mid=1.-smoothstep(.13,.62,w);
 let fine=1.-smoothstep(.015,.096,w);
 let grain=(worldNoise(q*7.821+salt*2.6)-.5)*mid;
 let pit=(worldNoise(q*22.941+grain)-.5)*fine;
 let stain=saturate(.61*drip+.29*broad+.23*salt+.16*grain-.065);
 let washed=smoothstep(.69,.87,stain);
 let limescale=smoothstep(.67,.84,.45*crust+.32*salt+.23*broad+.167*pit);
 let skin=select(vec2f(3.86,1.91),vec2f(8.64,3.18),tag==9.);
 let cell=q/skin;
 let local=(fract(cell)-.5)*skin;
 let edges=skin*.5-abs(local);
 let d=min(edges.x,edges.y);
 let line=(1.-smoothstep(.022,.064+w,d))*.077/(.077+w);
 let seat=mix(.5,worldNoise(floor(cell)*4.1),1.-smoothstep(.17,1.52,w));
 let spot=length(edges-vec2f(.329,.257));
 let bolt=(1.-smoothstep(.047,.085+w,spot))*.138/(.138+w);
 let ridge=(1.-smoothstep(.014,.061+w,abs(d-.112)))*mid;
 var patina=vec3f(.251,.084,.032);
 let wear=smoothstep(.595,.797,.4*broad+.46*crust+.233*salt+.24*grain+.131*pit+.073*ridge);
 let grainLight=.659+.272*broad+.168*crust+.214*grain+.106*pit;
 s.albedo*=grainLight*(.849+.251*seat-.183*stain);
 s.roughness=.44+stain*.21+.148*crust+.153*grain;
 s.metallic=select(.28,.76,tag==8.);
 s.occlusion=.957-.182*line-.289*bolt;
 s.emission=vec3f(0.);
 if(tag==9.){
  // Formwork, tie holes, efflorescence and rusty run-off below old anchors.
  let pour=(.5-worldNoise(q*vec2f(.137,5.417)))*mid;
  let rip=mix(.5,worldNoise(q*vec2f(.847,.038)+salt*.18),detail);
  let leak=smoothstep(.55,.91,rip+.31*drip+.11*grain)*smoothstep(.28,.72,broad);
  s.albedo*=1.+.173*pour-.236*washed-.37*leak-.49*line-.51*bolt+.13*ridge;
  s.albedo=mix(s.albedo,patina,.34*leak);
  s.albedo+=vec3f(.134,.127,.097)*limescale;
  s.roughness=.807+.131*salt-.122*washed;
  s.metallic=.027;
 }else if(tag==8.||tag==7.){
  let scratched=saturate(wear+.419*washed+.23*limescale);
  s.albedo=mix(s.albedo,patina*(.54+.53*drip+.31*salt+.29*grain),scratched*.786);
  s.albedo*=1.-.487*line+.28*ridge+.131*bolt;
  s.albedo+=vec3f(.084,.077,.069)*bolt;
  s.roughness=mix(s.roughness*.68,.8,scratched);
  s.metallic*=1.-.83*scratched;
  s.coat=(1.-scratched)*.21;
  s.coatRoughness=.333;
 }
 let water=1.-smoothstep(1.34,9.1,f.world.y-1.21*salt);
 s.albedo=mix(s.albedo,s.albedo*vec3f(.293,.43,.32),water);
 s.roughness*=1.-.468*water;
 let lateral=select(axis,bank,front&&!top);
 let along=vec3f(lateral.x,0.,lateral.y);
 let raised=select(sign(local.y),sign(local.x),edges.x<edges.y)*(.24*line-.07*ridge);
 let axisB=unit(cross(s.normal,along));
 let chip=.142*grain+.087*pit;
 s.normal=unit(s.normal+along*(chip+raised)+axisB*(.21*pit-.054*grain+.33*raised));
 if(tag==6.){
   let pane=vec2f(q.x/2.93,(q.y-.27)/5.24);
   let shutters=hash(floor(pane));
   let joint=1.-smoothstep(.026,.041+.33*w,abs(fract(pane.x)-.5));
   let beam=(1.-smoothstep(.01,.04+.21*w,abs(fract(pane.y)-.5)))*detail;
   s.albedo=vec3f(.017,.033,.041)*(.41+shutters*1.58)+vec3f(.15,.123,.09)*saturate(joint*detail+beam);
   s.roughness=.161+.286*stain;
   s.metallic=.75;
   s.emission=vec3f(.94,.601,.28)*(.019+.033*shutters);
 }
 if(tag==5.){
   s.emission=f.color.rgb*4.;
 }
 return s;
}
`;
