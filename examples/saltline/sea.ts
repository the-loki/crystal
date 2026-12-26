import { surface, transform } from "@crystal/geometry";
import type { Batch } from "@crystal/renderer";
import { type Memory, ResourceScope } from "@crystal/resources";
import type { SceneView } from "@crystal/view";
import { bayShore, islets, smooth } from "./islands.ts";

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
  const w = z.length - 1,
    h = x.length - 1;
  return surface(
    w,
    h,
    (u, v) => [x[Math.round(v * h)], 0, z[Math.round(u * w)]],
    (_, __, [a, , b]) => [shallows(a, b), 1, 1, 1],
    () => [0, 1, 0],
  );
}

const displacement = /* wgsl */ `
struct Vertex{point:vec3f, nx:f32, nyz:vec2f, uv:vec2f, color:vec4f}
@group(0) @binding(0) var<storage,read_write> mesh:array<Vertex>;
@group(0) @binding(1) var<uniform> seconds:f32;
@compute @workgroup_size(64)
fn swellField(@builtin(global_invocation_id) id:vec3u){
 let i=id.x;
 if(i>=arrayLength(&mesh)){return;}
 let p=mesh[i].point.xz;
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

export function createSea(device: GPUDevice, view: SceneView, memory: Memory) {
  return ResourceScope.build((scope) => {
    const ticket = memory.reserve("Swell clock", { vram: 4 });
    scope.defer(() => ticket.release(device.queue.onSubmittedWorkDone()));
    const clock = scope.own(
      device.createBuffer({
        label: "Sea time",
        size: 4,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.UNIFORM,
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
    const elapsed = new Float32Array(1);
    const remove = view.graph.use("sea", (passes) => [
      {
        name: "Ocean swell",
        writes: ["seaMesh"],
        run({ scene, encoder }) {
          elapsed[0] = scene.time ?? 0;
          device.queue.writeBuffer(clock, 0, elapsed);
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
 let eye=frame.eye.xyz-f.world;
 let v=unit(eye);
 let distance=length(eye);
 let near=1.-smoothstep(48.,340.,distance);
 let wm=f.world.xz;
 let domain=wm*vec2f(.23,.47);
 var ripples=vec2f(0.);
 var scale=domain;
 var speed=time;
 var amplitude=.051;
 for(var i=0;i<5;i++){
    let scroll=vec2f(.47,-.84)*speed;
    ripples+=vec2f(noise(scale+scroll)-.5,noise(scale.yx-scroll+18.53)-.5)*amplitude;
    scale=mat2x2f(1.68,-1.46,1.46,1.68)*scale;
    amplitude*=.83;
    speed*=1.43;
 }
 s.normal=unit(s.normal+vec3f(ripples.x,0.,ripples.y*1.77)*(.55+near*1.32));
 let variation=noise(wm*.028+noise(wm*.067));
 let crest=noise(wm*.33+vec2f(time*.16,time*.39));
 let lagoon=vec3f(.012,.396,.38)*(.61+.64*variation);
 let deep=mix(vec3f(.002,.037,.094),vec3f(.002,.143,.205),variation);
 let foam=smoothstep(.78,.96,crest+variation*.06)*smoothstep(.976,.998,shore);
 let water=mix(deep,lagoon,shore*shore*.98);
 let haze=saturate(distance*.001);
 let rim=pow(1.-saturate(v.y),5.);
 s.albedo=mix(water,vec3f(.8,.93,.95),foam);
 s.emission=water*.24+rim*vec3f(.009,.046,.089);
 s.roughness=mix(.113,.29,haze)+foam*.29;
 s.metallic=.05;
 return s;
}
`;
