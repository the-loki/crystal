import { flags } from "./flags.ts";
import { cedar, greywood } from "./kiosk.ts";
import { pots, seafront } from "./seafront.ts";
import { teaStop } from "./tea.ts";
import {
  ash,
  bone,
  cement,
  Frame,
  iron,
  jade,
  ochre,
  ore,
  rust,
  sides,
  slate,
  type Yard,
} from "./yard.ts";

const seats = [633, 659, 689, 731, 756, 793, 831, 873];
const cabinets = [638, 752, 847];

// Soft contact at lamplit ground level, where the single directional shadow
// no longer falls underneath the cart or pots. No overlaid ground geometry.
const patches = [
  ...pots.map(({ x, z, size }) => [x, z, size, size]),
  ...seats.map((x) => [x, -165.83, 2.61, 1.09]),
  ...cabinets.map((x) => [x, -165.31, 1.04, 1.05]),
  [...teaStop, 3.21, 1.871],
].map(([x, z, w, h]) => `vec4f(${x},${z.toFixed(3)},${(1 / w).toFixed(4)},${(1 / h).toFixed(4)})`);

export const paving = /* wgsl */ `
if(f.world.y>251.98&&f.world.y<252.045&&at.x>615.&&at.x<897.&&at.y> -187.5&&at.y< -162.5&&top&&w<.49){
 let lane=at.y+172.;
 let close=1.-smoothstep(.19,.49,w);
 let course=floor(at.y/.86);
 let joints=vec2f(at.x/1.74+.49*fract(course*.5),at.y/.86);
 let seam=min(fract(joints),1.-fract(joints))*vec2f(1.74,.86);
 let chipNoise=worldNoise(at*12.1+broad*3.2);
 let crack=min(seam.x,seam.y)+.034*(chipNoise-.52)+grain*.037;
 let edge=1.-smoothstep(.008,.026+w*.48,crack);
 let lip=1.-smoothstep(.004,.014+w*.24,abs(crack-.045));
 let stone=hash(floor(joints)+37.8);
 let dust=worldNoise(at*vec2f(.47,1.19)+.77*crust);
 let swept=smoothstep(2.8,5.5,abs(lane)+1.93*dust+.51*salt);
 let deposits=smoothstep(.34,.83,.44*swept+.37*dust+.22*grain+.25*chipNoise+.09*broad);
 let wear=worldNoise(at*vec2f(.069,3.14)+.27*crust);
 let wheel=1.-smoothstep(.05,.19+2.*w,abs(abs(lane+.64)-1.027));
 let rut=wheel*(.52+.48*wear);
 let wet=smoothstep(.64,.83,.31*broad+.57*crust+.24*dust+.091*grain);
 let lines=abs(lane-.5);
 let paint=(1.-smoothstep(.069,.109+w,abs(lines-3.36)))*(.31+.69*step(.07,fract(at.x*.141)));
 let dash=step(.66,fract(at.x*.273))*(1.-smoothstep(.044,.077+w,abs(lines-3.6)));
 let marks=saturate(paint+dash)*smoothstep(.371,.668,dust+.36*salt+.64*grain);
 let dye=mix(vec3f(.751,.512,.214),vec3f(.93,.342,.067),step(0.,lane));
 var road=mix(vec3f(.132,.12,.113),vec3f(.354,.267,.173),stone);
 road*=.817+.33*chipNoise+.31*grain+.17*pit+.25*crust;
 road=mix(road,dye,marks*.814);
 road=mix(road,vec3f(.456,.307,.168)*(.78+.37*salt+.33*grain),deposits*.78);
 road*=1.-.387*edge+.154*lip-.24*rut-.37*wet;
 if(at.y> -167.27){
   let patches=array<vec4f,${patches.length}>(${patches.join(",")});
   var rr=2.;
   for(var n=0u;n<${patches.length}u;n++){
     let item=patches[n];
     let dist=(at-item.xy)*item.zw;
     rr=min(rr,dot(dist,dist));
   }
   let skirt=1.-smoothstep(.13,1.4,rr);
   let border=smoothstep(-165.27,-163.74,at.y);
   let contact=max(skirt,.813*border);
   let day=smoothstep(.16,1.72,length(frame.radiance.rgb));
   road*=1.-mix(.858,.552,day)*contact;
   s.occlusion*=1.-.49*contact*close;
 }
 let tilt=select(vec2f(0.,sign(fract(joints.y)-.5)),vec2f(sign(fract(joints.x)-.5),0.),seam.x<seam.y);
 let grad=(axis*tilt.x+bank*tilt.y)*(.28*edge+.23*lip);
 s.normal=unit(s.normal+close*vec3f(grad.x+.13*grain,0.,grad.y+.13*pit));
 s.albedo=mix(s.albedo,road,close);
 s.roughness=mix(s.roughness,.777-.12*rut-.47*wet+.133*deposits,close);
 s.occlusion*=1.-.24*edge*close;
}
if(materialVariant()==2117u&&tag==10.){
 let margin=1.-smoothstep(.011,.061,min(uv.x,1.-uv.x));
 let rib=1.-smoothstep(.009,.038,abs(.5-uv.x));
 let stria=sin(uv.x*49.7)*fine;
 s.albedo=f.color.rgb*(.79+.331*salt+.113*stria+.35*rib);
 s.albedo+=vec3f(.291,.187,.048)*margin;
 s.roughness=.629-.125*uv.y;
 s.metallic=.018;
 s.occlusion=.53+.443*uv.y;
 let leaf=unit(mix(f.normal,s.normal,.27));
 s.normal=select(-leaf,leaf,dot(leaf,frame.eye.xyz-f.world)>=0.);
}
if(tag==0.){
 let grate=1.-smoothstep(.21,.273+3.4*w,abs(fract(at.x*8.48)-.5));
 s.albedo=vec3f(.098,.102,.091)*(.283+.79*grate)*(.71+.47*crust);
 s.metallic=.69;
 s.roughness=.43+.31*salt;
 s.occlusion=.43+.47*grate;
}
if(tag==2.){
 let timber=select(vec2f(q.x,q.y),vec2f(q.x,tile.y),top);
 let grain1=worldNoise(timber*vec2f(1.47,17.83)+.87*crust);
 let grain2=worldNoise(timber*vec2f(1.13,64.2)+1.37*grain1);
 s.albedo*=.68+.51*grain1+.27*grain2-.21*stain+.127*grain;
 s.albedo=mix(s.albedo,vec3f(.314,.245,.156),washed*.51);
 s.metallic=.026;
 s.roughness=.74+.17*crust;
}
`;

function seat(f: Frame, u: number, broken: boolean) {
  const z = -165.83;
  for (const s of sides) {
    f.block([u + s * 1.52, 252.33, z], [0.34, 0.83, 1.12], cement);
    f.beam([u + s * 1.47, 252.64, z + 0.24], [u + s * 1.47, 253.46, z + 0.58], 0.14, 0.21, iron);
  }
  for (let j = 0; j < 4; j++) {
    if (broken && j === 2) continue;
    f.block([u, 252.76, z - 0.412 + j * 0.273], [4.13, 0.139, 0.244], j % 3 ? cedar : greywood);
  }
  for (const i of [0, 1])
    f.block(
      [u, 253.07 + i * 0.298, z + 0.424 + i * 0.13],
      [4.16, 0.263, 0.132],
      i ? greywood : cedar,
      0,
      [-0.318, 0, 0],
    );
  if (broken)
    f.block([u - 0.26, 252.07, z - 1.03], [3.96, 0.139, 0.244], cedar, 0, [0, 0.207, 0.018]);
}

function gutter(f: Frame, x: number) {
  for (const d of sides) {
    const z = -171.51 + 4.73 * d;
    f.block([x, 252.014, z], [8.76, 0.071, 0.63], iron);
    f.block([x, 252.032, z - 0.317], [8.77, 0.084, 0.091], ore);
    f.block([x, 252.03, z + 0.298], [8.77, 0.082, 0.122], ash);
    f.block([x - 2.51, 252.046, z], [3.41, 0.057, 0.46], slate);
    f.block([x + 2.39, 252.046, z], [3.71, 0.057, 0.455], slate);
    f.block([x, 252.061, z], [1.31, 0.082, 0.51], [0.116, 0.101, 0.083, 0]);
  }
}

export function pavingDetails(yard: Yard) {
  seafront(yard);
  const f = new Frame();
  flags(yard, f);
  for (const [j, x] of seats.entries()) seat(f, x, j === 3 || j === 7);
  for (let i = 0; i < 30; i++) gutter(f, 624 + i * 8.81);
  for (const x of cabinets) {
    f.block([x, 252.54, -165.31], [1.06, 1.2, 1.12], jade);
    f.block([x, 253.16, -165.31], [1.24, 0.28, 1.21], bone);
    f.block([x, 253.32, -165.31], [0.63, 0.11, 0.63], iron);
    f.block([x, 252.66, -165.901], [0.59, 0.46, 0.12], ochre);
    f.block([x, 252.48, -165.93], [0.63, 0.14, 0.16], rust);
  }
  yard.add(f.finish(), undefined, 2114).castShadow = false;
}
