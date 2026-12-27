import { World } from "@crystal/core";
import { PostProcessor } from "@crystal/post";
import { Memory } from "@crystal/resources";
import { Volumes, volume } from "../src/index.ts";

export async function checkVolumeBloom(device: GPUDevice) {
  const memory = new Memory(),
    world = new World(),
    zones = new Volumes(world, { memory });
  const post = new PostProcessor(device, "rgba8unorm", { memory, hdr: true });
  const target = device.createTexture({
    size: [32, 32],
    format: "rgba8unorm",
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  const pixel = device.createBuffer({
    size: 256,
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
  });
  world.set(world.create(), volume, {
    shape: { type: "sphere", center: [0, 0, 0], radius: 1 },
    blendRadius: 2,
    post: { bloom: 2 },
  });
  zones.sync();
  async function frame(x: number) {
    const encoder = device.createCommandEncoder();
    const view = post.source(32, 32);
    encoder
      .beginRenderPass({
        colorAttachments: [
          { view, loadOp: "clear", clearValue: [2, 0.3, 0.1, 1], storeOp: "store" },
        ],
      })
      .end();
    post.render(encoder, target.createView(), zones.sample([x, 0, 0], { hdr: true }).post);
    encoder.copyTextureToBuffer(
      { texture: target, origin: [16, 16, 0] },
      { buffer: pixel, bytesPerRow: 256 },
      [1, 1, 1],
    );
    device.queue.submit([encoder.finish()]);
    await pixel.mapAsync(GPUMapMode.READ);
    const value = new Uint8Array(pixel.getMappedRange())[1];
    pixel.unmap();
    return value;
  }
  try {
    const outside = await frame(4),
      edge = await frame(2),
      inside = await frame(0);
    if (!(outside < edge && edge < inside && (await frame(3)) === outside))
      throw Error(`Unexpected volume bloom ramp: ${outside}, ${edge}, ${inside}`);
  } finally {
    zones.dispose();
    post.destroy();
    target.destroy();
    pixel.destroy();
  }
  await device.queue.onSubmittedWorkDone();
  if (memory.status().count) throw Error("Volume bloom retained allocations");
}
