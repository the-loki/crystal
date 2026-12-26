export interface Pixels {
  width: number;
  height: number;
  data: Uint8Array;
}

export type PixelRegion = { x: number; y: number; width: number; height: number };

export function pixelLayout(width: number, height: number) {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1)
    throw RangeError("Invalid readback extent");
  const row = width * 4;
  const bytesPerRow = Math.ceil(row / 256) * 256;
  const staging = bytesPerRow * (height - 1) + row;
  if (!Number.isSafeInteger(staging)) throw RangeError("Readback extent is too large");
  return { row, bytesPerRow, staging, packed: row * height };
}

export async function readPixels(
  device: GPUDevice,
  texture: GPUTexture,
  region?: PixelRegion,
): Promise<Pixels> {
  const { format } = texture;
  if (!["rgba8unorm", "bgra8unorm", "rgba8unorm-srgb", "bgra8unorm-srgb"].includes(format))
    throw Error(`Unsupported pixel format: ${format}`);
  const { x, y, width, height } = region ?? {
    x: 0,
    y: 0,
    width: texture.width,
    height: texture.height,
  };
  const { row, bytesPerRow, staging, packed } = pixelLayout(width, height);
  if (
    !Number.isInteger(x) ||
    !Number.isInteger(y) ||
    x < 0 ||
    y < 0 ||
    x + width > texture.width ||
    y + height > texture.height
  )
    throw RangeError("Readback outside texture");
  if (staging > device.limits.maxBufferSize)
    throw RangeError("Readback exceeds device buffer limit");
  const output = device.createBuffer({
    label: "Pixel readback",
    size: staging,
    usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
  });
  try {
    const encoder = device.createCommandEncoder();
    const target = height === 1 ? { buffer: output } : { buffer: output, bytesPerRow };
    encoder.copyTextureToBuffer({ texture, origin: [x, y] }, target, [width, height]);
    device.queue.submit([encoder.finish()]);
    await output.mapAsync(GPUMapMode.READ);
    const source = new Uint8Array(output.getMappedRange());
    const data = new Uint8Array(packed);
    for (let i = 0; i < height; i++)
      data.set(source.subarray(i * bytesPerRow, i * bytesPerRow + row), i * row);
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
