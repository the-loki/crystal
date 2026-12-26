export interface Pixels {
  width: number;
  height: number;
  data: Uint8Array;
}

export async function readPixels(device: GPUDevice, texture: GPUTexture): Promise<Pixels> {
  const { width, height, format } = texture;
  if (!["rgba8unorm", "bgra8unorm", "rgba8unorm-srgb", "bgra8unorm-srgb"].includes(format))
    throw Error(`Unsupported pixel format: ${format}`);
  const row = width * 4;
  const bytesPerRow = Math.ceil(row / 256) * 256;
  const output = device.createBuffer({
    label: "Pixel readback",
    size: bytesPerRow * height,
    usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
  });
  try {
    const encoder = device.createCommandEncoder();
    encoder.copyTextureToBuffer({ texture }, { buffer: output, bytesPerRow }, [width, height]);
    device.queue.submit([encoder.finish()]);
    await output.mapAsync(GPUMapMode.READ);
    const source = new Uint8Array(output.getMappedRange());
    const data = new Uint8Array(row * height);
    for (let y = 0; y < height; y++)
      data.set(source.subarray(y * bytesPerRow, y * bytesPerRow + row), y * row);
    if (format.startsWith("bgra")) {
      for (let i = 0; i < data.length; i += 4) {
        const b = data[i];
        data[i] = data[i + 2];
        data[i + 2] = b;
      }
    }
    return { width, height, data };
  } finally {
    output.destroy();
  }
}
