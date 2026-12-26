import { surface, transform } from "@crystal/geometry";
import type { Batch } from "@crystal/renderer";
import { type Memory, ResourceScope } from "@crystal/resources";
import type { SceneView } from "@crystal/view";
import { bayShore, islets, smooth } from "./islands.ts";
import { surfMap, surfReach } from "./surf.ts";

function spacing(lo: number, hi: number) {
  const values: number[] = [];
  for (let x = lo; x <= hi; x += 2.4) values.push(x);
  for (let k = 2.4; values[0] > -4300; k *= 1.159) values.unshift(values[0] - k);
  for (let k = 2.4; values[values.length - 1] < 5500; k *= 1.159)
    values.push(values[values.length - 1] + k);
  return values;
}

export function oceanGrid() {
  return { x: spacing(-611, 132), z: spacing(-96, 2110) };
}

export function shallows(x: number, z: number) {
  let water = Math.max(1, bayShore(z) - x);
  if (z > 385 && z < 790)
    water = Math.min(
      water,
      Math.hypot(Math.max(0, -80 - x), z - 425) + 6,
      Math.hypot(Math.max(0, -265 - x), z - 751) + 10,
    );
  for (let i = 0; i < 10; i++) {
    const isle = islets[i];
    const dx = (x - isle.x) / isle.rx,
      dz = (z - isle.z) / isle.rz;
    const n = dx * dx + dz * dz;
    if (n < 20) water = Math.min(water, (Math.sqrt(n) - 0.92) * Math.min(isle.rx, isle.rz));
  }
  return 1 - smooth(0, 84, water);
}

export function seaMesh() {
  const { x, z } = oceanGrid();
  const { distance, exposure } = surfMap(x, z);
  const w = z.length - 1,
    h = x.length - 1;
  return surface(
    w,
    h,
    (u, v) => [x[Math.round(v * h)], 0, z[Math.round(u * w)]],
    (u, v, [a, , b]) => {
      const k = Math.round(v * h) * z.length + Math.round(u * w);
      return [shallows(a, b), distance[k], exposure[k], 1];
    },
    () => [0, 1, 0],
  );
}

const displacement = /* wgsl */ `
struct Vertex{point:vec3f, nx:f32, nyz:vec2f, uv:vec2f, color:vec4f}
@group(0) @binding(0) var<storage,read_write> mesh:array<Vertex>;
struct Hull{center:vec2f, bow:vec2f, halfSize:vec2f, weight:f32, pad:f32}
struct Water{seconds:f32, count:f32, pad:vec2f, hulls:array<Hull>}
@group(0) @binding(1) var<storage,read> tide:Water;
fn contacts(p:vec2f)->f32{
 var cover=0.;
 for(var k=0u;k<u32(tide.count);k++){
   let hull=tide.hulls[k];
   let d=p-hull.center;
   let halfLength=hull.halfSize.x;
   if(dot(d,d)>halfLength*halfLength*4.){continue;}
   let s=dot(d,hull.bow);
   let t=dot(d,vec2f(hull.bow.y,-hull.bow.x));
   let flank=abs(t)-hull.halfSize.y*(1.-.365*smoothstep(.0,halfLength,s));
   let end=abs(s)-.898*halfLength;
   let radius=max(1.25,hull.halfSize.y);
   let ambient=1.-smoothstep(-.11*radius,1.76*radius,length(max(vec2f(end,flank),vec2f(0.))));
   cover=max(cover,hull.weight*ambient);
 }
 return cover;
}

@compute @workgroup_size(64)
fn swellField(@builtin(global_invocation_id) id:vec3u){
 let i=id.x;
 if(i>=arrayLength(&mesh)){return;}
 let p=mesh[i].point.xz;
 let seconds=tide.seconds;
 mesh[i].uv.x=contacts(p);
 let a=dot(p,vec2f(.31,.13))+.88*seconds;
 let b=dot(p,vec2f(-.11,.35))-1.08*seconds;
 let swell=.065*sin(a)+.05*sin(b);
 let slope=vec2f(.31,.13)*.065*cos(a)+vec2f(-.11,.35)*.05*cos(b);
 let n=normalize(vec3f(-slope.x,1.,-slope.y));
 mesh[i].point.y=swell;
 mesh[i].nx=n.x;
 mesh[i].nyz=n.yz;
}
`;

export function createSea(
  device: GPUDevice,
  view: SceneView,
  memory: Memory,
  waterlines: Float32Array<ArrayBuffer>,
) {
  return ResourceScope.build((scope) => {
    const ticket = memory.reserve("Swell and hulls", {
      vram: waterlines.byteLength,
      ram: waterlines.byteLength,
    });
    scope.defer(() => ticket.release(device.queue.onSubmittedWorkDone()));
    const clock = scope.own(
      device.createBuffer({
        label: "Sea time and hulls",
        size: waterlines.byteLength,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.STORAGE,
      }),
    );
    const { renderer } = view;
    const mesh = scope.own(renderer.createDynamicMesh(seaMesh(), "storage"));
    const { x, z } = oceanGrid();
    mesh.invalidate([x[0], -0.116, z[0]], [x[x.length - 1], 0.116, z[z.length - 1]]);
    const pbr = scope.own(renderer.createMaterial({ variant: 4 }));
    const batches: Batch[] = [
      {
        surface: "custom",
        pbr,
        mesh,
        instances: [{ model: transform() }],
        castShadow: false,
        revision: 0,
      },
    ];
    const pipeline = device.createComputePipeline({
      label: "Coastal wave field",
      layout: "auto",
      compute: {
        module: device.createShaderModule({ code: displacement }),
        entryPoint: "swellField",
      },
    });
    const bind = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: mesh.vertex } },
        { binding: 1, resource: { buffer: clock } },
      ],
    });
    const remove = view.graph.use("sea", (passes) => [
      {
        name: "Ocean swell",
        writes: ["seaMesh"],
        run({ encoder }) {
          device.queue.writeBuffer(clock, 0, waterlines, 0, 4 + 8 * waterlines[1]);
          const pass = encoder.beginComputePass({ label: "Ocean swell" });
          pass.setPipeline(pipeline);
          pass.setBindGroup(0, bind);
          pass.dispatchWorkgroups(Math.ceil(mesh.vertex.size / (48 * 64)));
          pass.end();
        },
      },
      ...passes.map((p) =>
        p.name === "Forward" ? { ...p, reads: [...(p.reads ?? []), "seaMesh"] } : p,
      ),
    ]);
    scope.defer(remove);
    return { batches };
  });
}

export const seaSurfaceWGSL = /* wgsl */ `
if(materialVariant()==4u){
 let shore=f.color.r;
 let beach=f.color.g*${surfReach}.;
 let eye=frame.eye.xyz-f.world;
 let v=unit(eye);
 let distance=length(eye);
 let near=1.-smoothstep(56.,415.,distance);
 let wm=f.world.xz;
 let pixel=max(length(worldDx),length(worldDy));
 let exposure=f.color.b;
 let wind=vec2f(-.938,-.177);
 let chop=noise(wm*.046+time*.116*wind);
 var ripples=vec2f(0.);
 var scale=wm*vec2f(.224,.429);
 var speed=time;
 var amplitude=.066;
 var footprint=pixel*.43;
 var loss=.0;
 for(var i=0;i<5;i++){
    let scroll=wind*speed;
    let visible=1.-smoothstep(.261,1.03,footprint);
    loss+=amplitude*(1.-visible);
    if(visible>0.) {
      let steep=vec2f(noise(scale+scroll)-.5,noise(scale.yx-scroll+18.53)-.5);
      ripples+=steep*(amplitude*visible);
    }
    scale=mat2x2f(1.68,-1.46,1.46,1.68)*scale;
    amplitude*=.83;
    footprint*=2.226;
    speed*=1.43;
 }
 let shelf=1.-smoothstep(1.7,22.,beach);
 let rough=(.738+near*.94)*(.733+.455*chop)*(.61+.39*exposure);
 s.normal=unit(s.normal+vec3f(ripples.x,0.,ripples.y*1.64)*rough);
 let variation=noise(wm*.028+noise(wm*.067));

 let lagoon=vec3f(.007,.366,.359)*(.73+.53*variation);
 let deep=mix(vec3f(.002,.036,.072),vec3f(.003,.091,.145),variation);
 let coast=max(shore*shore*.92,shelf*.75);
 let water=mix(deep,lagoon,coast);
 let haze=saturate(distance*.001);
 let rim=pow(1.-saturate(v.y),5.);
 var foam=.0;
 if(beach<23.) {
   let crest=mix(noise(wm*.618+vec2f(time*.16,time*.39)),.5,smoothstep(.53,1.96,pixel));
   let sheet=noise(wm*.362+vec2f(-.193,.311)*time);
   let wash=beach+1.538*chop+.914*sheet+time*1.68;
   let line=abs(fract(wash*.183)-.5);
   let ridge=mix(1.-smoothstep(.081,.231,line),.26,smoothstep(1.24,4.,pixel));
   let churn=1.-smoothstep(.5,4.79,beach);
   let bubbles=smoothstep(.319,.727,.453*sheet+.386*crest+.161*chop);
   foam=saturate((.84*ridge+.091)*bubbles*shelf*(exposure*.68+.32)+churn*(.276+.71*crest));
 }
 let contact=1.-smoothstep(.0,9.,beach);
 s.occlusion=1.-(.6+.4*rim)*(.12*(1.-exposure)+.38*contact);
 s.albedo=mix(water*(1.-.47*contact),vec3f(.736,.919,.913),foam);
 s.emission=water*(.163+.283*coast)+rim*vec3f(.009,.037,.068)+foam*vec3f(.116,.211,.196);
 s.roughness=.133+.059*chop+loss*.343+.027*haze+.269*foam;
 let hull=uv.x*(.92+.08*chop);
 s.occlusion*=1.-.91*hull;
 s.albedo*=1.-.52*hull;
 s.emission*=1.-.73*hull;
 s.roughness+=.27*hull;
 s.metallic=.033;
 return s;
}
`;
