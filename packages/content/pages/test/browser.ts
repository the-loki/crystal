import { Memory } from "@crystal/resources";
import { PageTable } from "../src/index.ts";

function expect(test: unknown, reason: string): asserts test {
  if (!test) throw Error(reason);
}

export async function checkPageFeedback(device: GPUDevice) {
  const memory = new Memory({ ram: 8192, vram: 8192 });
  const pages = new PageTable(device, { capacity: 2, maxLevel: 3, memory });
  const program = device.createComputePipeline({
    layout: "auto",
    compute: {
      module: device.createShaderModule({
        code: `
   @group(0) @binding(0) var<storage,read> mappings:array<u32>;
   @group(0) @binding(1) var<storage,read_write> feedback:array<atomic<u32>>;
   @compute @workgroup_size(64) fn main(){
     if(mappings[0]==1u && mappings[64]==2u){
       atomicOr(&feedback[1],1u<<31u);
       atomicOr(&feedback[2],1u);
     }
     if(mappings[64]==0u&&mappings[5]==2u){atomicOr(&feedback[0],2u);}
   }`,
      }),
    },
  });
  const group = device.createBindGroup({
    layout: program.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: pages.table } },
      { binding: 1, resource: { buffer: pages.feedback } },
    ],
  });
  function dispatch(id: number) {
    pages.update([id]);
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(program);
    pass.setBindGroup(0, group);
    pass.dispatchWorkgroups(2);
    pass.end();
    const read = pages.capture(encoder);
    device.queue.submit([encoder.finish()]);
    return read();
  }
  try {
    const [a, b] = await Promise.all([dispatch(64), dispatch(5)]);
    expect(a.join(",") === "63,64" && b.join(",") === "1", "Missing or stale page requests");
    expect(memory.status().vram.used >= 340, "Page mappings missing from VRAM");
    expect(memory.status().ram.used >= 340, "Page mappings missing from RAM");
  } finally {
    pages.destroy();
  }
  await device.queue.onSubmittedWorkDone();
  expect(memory.status().count === 0, "Page table leaked its reservations");
}
