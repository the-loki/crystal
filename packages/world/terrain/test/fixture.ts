import { submitCommands } from "@crystal/gpu";

export function check(pass: boolean, message: string) {
  if (!pass) throw Error(message);
}

// Inspect the generated vertex storage before the indexed render pass.
export function reader(device: GPUDevice, n: number) {
  const pipeline = device.createComputePipeline({
    layout: "auto",
    compute: {
      module: device.createShaderModule({
        code: `
@group(0) @binding(0) var<storage,read> source:array<vec4f>;
@group(0) @binding(1) var<storage,read_write> dest:array<vec4f>;
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id:vec3u) {
 let i=id.x;
 if(i<arrayLength(&dest)){dest[i]=source[i*3u];}
}`,
      }),
    },
  });
  const bytes = n * 16;
  const output = device.createBuffer({
    size: bytes,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
  });
  const staging = device.createBuffer({
    size: bytes,
    usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
  });
  return {
    async copy(vertex: GPUBuffer) {
      const group = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [vertex, output].map((buffer, binding) => ({ binding, resource: { buffer } })),
      });
      submitCommands(device, (e) => {
        const pass = e.beginComputePass();
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, group);
        pass.dispatchWorkgroups(Math.ceil(n / 64));
        pass.end();
        e.copyBufferToBuffer(output, 0, staging, 0, bytes);
      });
      await staging.mapAsync(GPUMapMode.READ);
      const data = new Float32Array(staging.getMappedRange()).slice();
      staging.unmap();
      return data;
    },
    destroy() {
      output.destroy();
      staging.destroy();
    },
  };
}
