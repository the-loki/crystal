import { invert, multiply, transformPoint } from "@crystal/geometry";
import { timedPass } from "@crystal/graph";
import type { ShadowReceivers } from "@crystal/renderer";
import { indexing, request } from "./shader.ts";

const label = "Shadow receivers";
export const receiverBytes = 80;

function source(maxLevel: number, samples: number) {
  return /*wgsl*/ `
struct View { toLight:mat4x4f, eye:vec4f }
@group(0) @binding(0) var<uniform> view:View;
@group(0) @binding(1) var field:${samples === 1 ? "texture_depth_2d" : "texture_depth_multisampled_2d"};
@group(0) @binding(2) var<storage,read_write> pages:array<atomic<u32>>;
${indexing}
fn receiver(pixel:vec2u, size:vec2u, distance:f32)->u32{
  if(distance<=0.){return 0xffffffffu;}
  let xy=(vec2f(pixel)+.5)/vec2f(size);
  let clip=vec4f(xy*vec2f(2.,-2.)+vec2f(-1.,1.),distance,1.);
  let projected=view.toLight*clip;
  if(projected.w==0.){return 0xffffffffu;}
  let pos=projected.xyz/projected.w;
  if(max(max(abs(pos.x),abs(pos.y)),abs(2.*pos.z-1.))>=1.){return 0xffffffffu;}
  let uv=pos.xy*vec2f(.5,-.5)+.5;
  let z=pos.z;
  let side=${2 ** maxLevel}u;
  let id=pageIndex(side,uv);
  ${request(maxLevel, "view.eye")}
  return demand;
}

@compute @workgroup_size(8,8) fn gather(@builtin(global_invocation_id) index:vec3u){
  let size=textureDimensions(field);
  var last=0xffffffffu;
  // Inspect all samples, combining consecutive requests inside each 2x2 tile.
  for(var y=0u;y<2u;y++){
    for(var x=0u;x<2u;x++){
      let pixel=index.xy*2u+vec2u(x,y);
      if(any(pixel>=size)){continue;}
      for(var sample=0u;sample<${samples}u;sample++){
        let distance=textureLoad(field,pixel,${samples === 1 ? "0" : "sample"});
        let id=receiver(pixel,size,distance);
        if(id!=last && id!=0xffffffffu){
          atomicOr(&pages[id>>5u],1u<<(id&31u));
          last=id;
        }
      }
    }
  }
}
`;
}

export function gatherReceivers(device: GPUDevice, maxLevel: number, feedback: GPUBuffer) {
  const params = new Float32Array(20);
  const buffer = device.createBuffer({
    label,
    size: receiverBytes,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  const bindings = new WeakMap<GPUTexture, GPUBindGroup>();
  const variants = new Map<number, GPUComputePipeline>();
  function pipeline(samples: number) {
    let kernel = variants.get(samples);
    if (!kernel) {
      const module = device.createShaderModule({ label, code: source(maxLevel, samples) });
      kernel = device.createComputePipeline({ label, layout: "auto", compute: { module } });
      variants.set(samples, kernel);
    }
    return kernel;
  }
  function receivers(encoder: GPUCommandEncoder, { depth, camera, light }: ShadowReceivers) {
    const kernel = pipeline(depth.sampleCount);
    let group = bindings.get(depth);
    if (!group) {
      group = device.createBindGroup({
        layout: kernel.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer } },
          { binding: 1, resource: depth.createView() },
          { binding: 2, resource: { buffer: feedback } },
        ],
      });
      bindings.set(depth, group);
    }
    params.set(multiply(light, invert(camera.viewProjection)));
    params.set(transformPoint(light, camera.position), 16);
    device.queue.writeBuffer(buffer, 0, params);
    const pass = encoder.beginComputePass(timedPass(encoder, { label }));
    pass.setPipeline(kernel);
    pass.setBindGroup(0, group);
    pass.dispatchWorkgroups(Math.ceil(depth.width / 16), Math.ceil(depth.height / 16));
    pass.end();
  }
  return { receivers, destroy: () => buffer.destroy() };
}
