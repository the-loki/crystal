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
 let tower=materialVariant()==2104u;
 let rotating=materialVariant()==2101u||materialVariant()==2106u||materialVariant()==2110u;
 let wall=select(select(vec2f(tile.x,f.world.y),at,top),uv,rotating);
 let q=select(wall,vec2f(abs(uv.x),f.world.y),tower);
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
 if(tower){
   let rim=uv.y;
   let stainMap=worldNoise(vec2f(q.x*.29,rim*2.9));
   let smoke=smoothstep(.74,1.13,rim+.13*stainMap+.02*drip);
   let tinted=smoothstep(.19,.46,rim+.08*drip);
   let spall=smoothstep(.52,.74,.39*salt+.36*crust+.21*grain+.33*stainMap);
   let band=step(.813,rim)*step(rim,.909);
   let mark=step(.933,rim)*step(rim,.956);
   let dyed=mix(vec3f(.397,.049,.011),vec3f(.66,.163,.042),stainMap);
   let lime=vec3f(.292,.22,.143)*(.53+.92*drip);
   let stripe=mix(dyed,lime,spall);
   if(uv.x>0.){
      s.albedo=mix(s.albedo,stripe,(mark+band)*.903);
      s.albedo*=mix(.48,1.,tinted)*(.83+.39*stainMap);
   }else{
      s.albedo*=.26+.78*pow(saturate(rim),2.);
   }
   s.albedo*=1.-.77*smoke;
   s.occlusion*=.921-.21*spall;
 }
 // Pale tidemarks and oxides follow one old reservoir level through the gate.
 if(f.world.y<112.&&tag>6.&&abs(at.y-73.)<221.&&abs(at.x-58.)<273.){
   let edge=f.world.y-87.2-1.12*broad-.55*salt-.11*grain;
   let below=1.-smoothstep(-.61,.31,edge);
   let chalk=(1.-smoothstep(.46,2.5+w,abs(edge)))*(.64+.51*drip-.22*salt);
   let bloom=smoothstep(.52,.87,.42*crust+.32*drip+.35*grain+.367*broad)*below;
   s.albedo=mix(s.albedo,s.albedo*vec3f(.51,.73,.55),below);
   s.albedo=mix(s.albedo,vec3f(.136,.173,.084)*(.38+.42*salt),bloom*.65);
   s.albedo+=vec3f(.331,.287,.179)*chalk;
   s.roughness=max(s.roughness,.657+.16*below);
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
 if(tag==3.){
   let chip=smoothstep(.552,.775,.35*salt+.37*crust+.27*stain+.153*grain+.13*pit);
   s.albedo=mix(s.albedo*1.32,vec3f(.161,.068,.023),chip);
   s.metallic=.23;
   s.emission=f.color.rgb*f.material.z*(1.-.65*chip);
 }
 if(tag==4.){
   let ridge=sin(q.x*15.71)*detail;
   s.albedo*=.59+.22*ridge+.38*salt-.11*drip;
   s.metallic=.59;
   s.normal=unit(s.normal+along*ridge*.41);
 }
 if(tag==6.){
   let pane=q/vec2f(2.93,5.24);
   let view=fract(pane);
   let room=floor(pane)+floor(tile.y*.1);
   let lamp=hash(room);
   let seed=hash(room*1.31+2.751);
   let film=1.-smoothstep(.47,2.17,w);
   let frame=(1.-smoothstep(.015,.021+.21*w,min(view.x,1.-view.x)))*detail;
   let bar=(1.-smoothstep(.004,.013+.1*w,abs(view.y-.66)))*detail;
   let glazing=vec3f(.013,.043,.052)*(.36+2.64*seed);
   let boards=vec3f(.364,.17,.044)*(.12+.86*drip+.28*grain);
   let repair=smoothstep(.811,.96,lamp+.184*broad-.06);
   let cracked=smoothstep(.68,.81,seed+.42*(crust-.53)+.24*(salt-.48));
   let missing=saturate((seed-.51)*3.1)*(1.-repair);
   let shade=mix(.73,1.-smoothstep(.25+seed*.45,.28+seed*.45,view.y),detail);
   let roomLight=vec3f(.089,.067,.044)*shade*smoothstep(.33,.61,lamp);
   let glass=mix(glazing+roomLight,vec3f(.002),cracked);
   let sash=vec3f(.162,.159,.123)*(.71+.36*stain);
   s.albedo=mix(vec3f(.035,.043,.038),mix(glass,boards,repair),film);
   s.albedo=mix(s.albedo,sash,saturate(frame+bar));
   s.roughness=.131+.264*stain+.197*cracked+.208*repair;
   s.metallic=.72-.31*cracked-.17*repair;
   s.occlusion=.84-.63*missing;
   s.emission=vec3f(.87,.36,.178)*(.009+.02*lamp)*(1.-missing);
 }
 if(tag==5.){
   s.emission=f.color.rgb*select(4.,.37+5.32*f.material.z,materialVariant()==2107u);
 }
 return s;
}
`;
