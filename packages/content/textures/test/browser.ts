import { readPixels } from "@crystal/gpu";
import { Memory } from "@crystal/resources";
import { prepareMipmaps, Textures } from "@crystal/textures";

function check(ok: unknown, why: string): asserts ok {
  if (!ok) throw Error(why);
}
function close(a: number, b: number) {
  check(Math.abs(a - b) <= 2, `Expected ${b}, got ${a}`);
}
async function level(device: GPUDevice, texture: GPUTexture, mipLevel: number) {
  const buffer = device.createBuffer({
    size: 4,
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
  });
  try {
    const encoder = device.createCommandEncoder();
    encoder.copyTextureToBuffer({ texture, mipLevel }, { buffer }, [1, 1]);
    device.queue.submit([encoder.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    return Array.from(new Uint8Array(buffer.getMappedRange()));
  } finally {
    buffer.destroy();
  }
}
export async function textureLiveMipmaps(device: GPUDevice) {
  const size = { width: 13, height: 7 };
  const texture = device.createTexture({
    size,
    format: "rgba8unorm",
    mipLevelCount: 4,
    usage:
      GPUTextureUsage.RENDER_ATTACHMENT |
      GPUTextureUsage.TEXTURE_BINDING |
      GPUTextureUsage.COPY_SRC,
  });
  const bad = device.createTexture({
    size,
    format: "rgba8unorm",
    mipLevelCount: 4,
    usage: GPUTextureUsage.TEXTURE_BINDING,
  });
  try {
    let caught = false;
    try {
      prepareMipmaps(device, bad);
    } catch (e) {
      caught = e instanceof RangeError;
    }
    check(caught, "Accepted a read-only image");
    const update = prepareMipmaps(device, texture);
    const view = texture.createView({ mipLevelCount: 1 });
    for (const red of [0.246, 0.973, 0.142]) {
      const encoder = device.createCommandEncoder();
      encoder
        .beginRenderPass({
          colorAttachments: [
            { view, loadOp: "clear", storeOp: "store", clearValue: [red, 0, 0, 1] },
          ],
        })
        .end();
      update(encoder);
      device.queue.submit([encoder.finish()]);
      close((await level(device, texture, 3))[0], Math.round(red * 255));
    }
  } finally {
    texture.destroy();
    bad.destroy();
  }
}

export async function textureMipFiltering(device: GPUDevice) {
  const memory = new Memory();
  const loader = new Textures(device, { memory });
  const source = { width: 2, height: 1, data: new Uint8Array([255, 255, 255, 255, 0, 0, 0, 255]) };
  const image = loader.upload(source, { kind: "color" });
  const scalar = loader.upload(source, { kind: "data" });
  const odd = loader.upload(
    {
      width: 5,
      height: 1,
      data: new Uint8Array(Array.from({ length: 20 }, (_, i) => (i > 15 ? 255 : 0))),
    },
    { kind: "data" },
  );
  const bump = loader.upload(
    { ...source, data: new Uint8Array([255, 128, 128, 255, 128, 128, 255, 255]) },
    { kind: "normal" },
  );
  try {
    check(image.texture.mipLevelCount === 2 && image.bytes === 12, "Color chain size");
    check(image.texture.format === "rgba8unorm-srgb", "Missing color transfer");
    check(memory.status().vram.used === 68, "Incorrect image accounting");
    close((await level(device, image.texture, 1))[0], 188);
    close((await level(device, scalar.texture, 1))[0], 128);
    close((await level(device, odd.texture, 2))[0], 51);
    const n = await level(device, bump.texture, 1);
    close(n[0], 218);
    close(n[1], 128);
    close(n[2], 218);
    const canvas = new OffscreenCanvas(8, 4);
    const ctx = canvas.getContext("2d");
    check(ctx, "2D context unavailable");
    ctx.fillStyle = "#a64825";
    ctx.fillRect(0, 0, 8, 4);
    const blob = await canvas.convertToBlob();
    const file = await loader.decode(blob, { width: 8, height: 4, kind: "color" });
    const original = await readPixels(device, file.texture);
    close(original.data[0], 166);
    close((await level(device, file.texture, 3))[0], 166);
    check(
      loader.inspect().count === 5 && loader.inspect().bytes === 240,
      "Missing texture statistics",
    );
    file.destroy();
    file.destroy();
    let rejected = false;
    try {
      await loader.decode(blob, { width: 8, height: 3, kind: "color" });
    } catch {
      rejected = true;
    }
    check(rejected && loader.inspect().count === 4, "Unexpected decoded size was accepted");
  } finally {
    loader.destroy();
    loader.destroy();
    await device.queue.onSubmittedWorkDone();
    check(memory.status().count === 0, "Texture leak");
  }
}
