import type { Vec3 } from "@crystal/renderer";
import { type Memory, ResourceScope } from "@crystal/resources";

export function layout(): GPUBindGroupLayoutEntry[] {
  const visibility = GPUShaderStage.FRAGMENT;
  return [
    { binding: 20, visibility, texture: { viewDimension: "3d" } },
    { binding: 21, visibility, buffer: { type: "uniform" } },
  ];
}

export function lighting(capacity: number, group = 2) {
  return /* wgsl */ `
struct IrradianceCell {
  lo:vec4f,
  hi:vec4f,
}
struct IrradianceGrid {
  control:vec4f,
  cells:array<IrradianceCell,${capacity}>,
}
@group(${group}) @binding(20) var irradianceAtlas:texture_3d<f32>;
@group(${group}) @binding(21) var<uniform> irradianceGrid:IrradianceGrid;

// Six directional lobes run along X. A partition occupies one slab along Z.
const irradianceDivisions=vec3f(6.,1.,${capacity}.);
fn irradianceLobe(uvw:vec3f,face:f32)->vec3f {
  let at=(uvw+vec3f(face,0.,0.))/irradianceDivisions;
  return textureSampleLevel(irradianceAtlas,mapSampler,at,0.).rgb;
}
fn worldIrradiance(world:vec3f,normal:vec3f)->vec3f {
  let control=irradianceGrid.control;
  if(control.x==0.||control.y==0.){return vec3f(0.);}
  let n=normalize(normal);
  let p=world+n*control.z;
  let face=vec3f(0.,2.,4.)+select(vec3f(0.),vec3f(1.),n<vec3f(0.));
  let margin=0.5*irradianceDivisions/vec3f(textureDimensions(irradianceAtlas));
  var total=vec3f(0.);
  var weights=0.;
  for(var i=0u;i<u32(control.x);i++){
    let cell=irradianceGrid.cells[i];
    if(any(p<cell.lo.xyz)||any(p>=cell.hi.xyz)){continue;}
    let uvw=clamp((p-cell.lo.xyz)/(cell.hi.xyz-cell.lo.xyz),margin,1.-margin)+vec3f(0.,0.,cell.hi.w);
    let weightN=n*n;
    let rgb=irradianceLobe(uvw,face.x)*weightN.x
           +irradianceLobe(uvw,face.y)*weightN.y
           +irradianceLobe(uvw,face.z)*weightN.z;
    var weight=1.;
    if(cell.lo.w>0.){
      let edge=min(p-cell.lo.xyz,cell.hi.xyz-p);
      weight=smoothstep(0.,cell.lo.w,min(edge.x,min(edge.y,edge.z)));
    }
    total+=rgb*weight;
    weights+=weight;
  }
  return total*control.y/max(1.,weights);
}
`;
}

export function evaluator(
  device: GPUDevice,
  capacity: number,
  entries: readonly GPUBindGroupEntry[],
  memory?: Memory,
) {
  const pipeline = device.createComputePipeline({
    label: "Inspect irradiance",
    layout: "auto",
    compute: {
      entryPoint: "inspect",
      module: device.createShaderModule({
        code:
          lighting(capacity, 0) +
          /* wgsl */ `
@group(0) @binding(0) var<storage,read_write> query:array<vec4f,2>;
@group(0) @binding(1) var mapSampler:sampler;
@compute @workgroup_size(1)
fn inspect(){
  query[0]=vec4f(worldIrradiance(query[0].xyz,query[1].xyz),1.);
}
`,
      }),
    },
  });
  const sampler = device.createSampler({ minFilter: "linear", magFilter: "linear" });
  return async (point: Vec3, normal: Vec3): Promise<Vec3> => {
    const scope = new ResourceScope();
    try {
      const ticket = memory?.reserve("Inspect irradiance", { ram: 48, vram: 48 });
      scope.defer(() => ticket?.release());
      const query = scope.own(
        device.createBuffer({
          usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
          size: 32,
          mappedAtCreation: true,
        }),
      );
      new Float32Array(query.getMappedRange()).set([...point, 0, ...normal, 0]);
      query.unmap();
      const reply = scope.own(
        device.createBuffer({
          usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
          size: 16,
        }),
      );
      const group = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
          ...entries,
          { binding: 0, resource: { buffer: query } },
          { binding: 1, resource: sampler },
        ],
      });
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginComputePass();
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, group);
      pass.dispatchWorkgroups(1);
      pass.end();
      encoder.copyBufferToBuffer(query, 0, reply, 0, 16);
      device.queue.submit([encoder.finish()]);
      await reply.mapAsync(GPUMapMode.READ);
      const [r, g, b] = new Float32Array(reply.getMappedRange());
      return [r, g, b];
    } finally {
      scope.destroy();
    }
  };
}
