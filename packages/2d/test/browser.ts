import { SpriteBatch } from "@crystal/2d";

function output(device: GPUDevice) {
  return device.createTexture({
    size: [64, 64],
    format: "rgba8unorm",
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
}

async function pixels(device: GPUDevice, encoder: GPUCommandEncoder, target: GPUTexture) {
  const buffer = device.createBuffer({
    size: 64 * 256,
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
  });
  encoder.copyTextureToBuffer({ texture: target }, { buffer, bytesPerRow: 256 }, [64, 64]);
  device.queue.submit([encoder.finish()]);
  await buffer.mapAsync(GPUMapMode.READ);
  const data = new Uint8Array(buffer.getMappedRange()).slice();
  buffer.destroy();
  return (x: number, y: number, expected: readonly number[]) => {
    const index = y * 256 + x * 4;
    if (expected.some((value, i) => Math.abs(data[index + i] - value) > 2))
      throw Error(`Pixel ${x},${y} was ${data.slice(index, index + 4)}. Expected ${expected}.`);
  };
}

export async function checkSprites(device: GPUDevice) {
  const batch = new SpriteBatch(device, "rgba8unorm");
  const target = output(device);
  const encoder = device.createCommandEncoder();
  const stats = batch.render(
    encoder,
    target.createView(),
    64,
    64,
    [
      { x: 8, y: 8, width: 32, height: 32, color: [1, 0, 0, 1], opacity: 0.5, layer: 1 },
      { x: 0, y: 0, width: 32, height: 32, color: [0, 0, 1, 1] },
    ],
    { clear: [0, 0, 0, 1] },
  );
  if (stats.sprites !== 2 || stats.drawCalls !== 1)
    throw Error("Adjacent sprites should share a draw.");
  const pixel = await pixels(device, encoder, target);
  pixel(2, 2, [0, 0, 255, 255]);
  pixel(12, 12, [128, 0, 128, 255]);
  pixel(36, 36, [128, 0, 0, 255]);
  pixel(62, 62, [0, 0, 0, 255]);
  batch.destroy();
  target.destroy();
}

export async function checkSpriteAtlas(device: GPUDevice) {
  const batch = new SpriteBatch(device, "rgba8unorm");
  const texture = device.createTexture({
    size: [2, 1],
    format: "rgba8unorm",
    usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.TEXTURE_BINDING,
  });
  device.queue.writeTexture(
    { texture },
    new Uint8Array([255, 0, 0, 255, 0, 255, 0, 255]),
    {},
    [2, 1],
  );
  const target = output(device);
  const encoder = device.createCommandEncoder();
  const red = { x: 0, y: 0, width: 1, height: 1 };
  const green = { ...red, x: 1 };
  const stats = batch.render(
    encoder,
    target.createView(),
    64,
    64,
    [
      { x: 0, y: 0, width: 32, height: 64, source: red, texture },
      { x: 32, y: 0, width: 32, height: 64, source: green, texture },
      { x: 10, y: 10, width: 44, height: 44, color: [0, 0, 1, 1] },
      { x: 22, y: 22, width: 20, height: 20, color: [0.5, 1, 1, 1], source: red, texture },
    ],
    { clear: [0, 0, 0, 1] },
  );
  if (stats.drawCalls !== 3) throw Error(`Expected three ordered draws, got ${stats.drawCalls}.`);
  const pixel = await pixels(device, encoder, target);
  pixel(31, 4, [255, 0, 0, 255]);
  pixel(32, 4, [0, 255, 0, 255]);
  pixel(16, 16, [0, 0, 255, 255]);
  pixel(32, 32, [128, 0, 0, 255]);
  batch.destroy();
  texture.destroy();
  target.destroy();
}

export async function checkSpriteShapes(device: GPUDevice) {
  const batch = new SpriteBatch(device, "rgba8unorm");
  const target = output(device);
  const encoder = device.createCommandEncoder();
  const stats = batch.render(
    encoder,
    target.createView(),
    64,
    64,
    [
      {
        x: 10,
        y: 4,
        width: 8,
        height: 28,
        rotation: Math.PI / 2,
        transform: [1, 0, 0, 1, 4, 0],
        clip: { x: 12, y: 0, width: 32, height: 64 },
        color: [1, 0, 0, 1],
      },
      {
        x: 0,
        y: 30,
        width: 32,
        height: 32,
        radius: 16,
        color: [0, 1, 0, 1],
        stroke: [1, 0, 1, 1],
        strokeWidth: 4,
      },
      { x: 20, y: 10, width: 4, height: 12, transform: [1, 0, 1, 1, 8, 20], color: [0, 0, 1, 1] },
    ],
    { clear: [0, 0, 0, 1] },
  );
  if (stats.drawCalls !== 1) throw Error("Clip, transform and stroke must vary per instance.");
  const pixel = await pixels(device, encoder, target);
  pixel(8, 18, [0, 0, 0]);
  pixel(14, 18, [255, 0, 0]);
  pixel(29, 18, [255, 0, 0]);
  pixel(16, 11, [0, 0, 0]);
  pixel(1, 31, [0, 0, 0]);
  pixel(16, 32, [255, 0, 255]);
  pixel(16, 46, [0, 255, 0]);
  pixel(48, 38, [0, 0, 255]);
  pixel(39, 38, [0, 0, 0]);
  batch.destroy();
  target.destroy();
}

export async function checkSpriteMaterial(device: GPUDevice) {
  const batch = new SpriteBatch(device, "rgba8unorm");
  const gradient = batch.material(`
   fn shade(texel:vec4f,uv:vec2f,tint:vec4f,data:vec4f)->vec4f {
    return vec4f(uv.x,tint.g,data.b,texel.a);
   }`);
  const target = output(device);
  const encoder = device.createCommandEncoder();
  const stats = batch.render(
    encoder,
    target.createView(),
    64,
    64,
    [
      {
        x: 0,
        y: 0,
        width: 64,
        height: 64,
        material: gradient,
        color: [1, 0.25, 1, 1],
        data: [0, 0, 0.5, 0],
      },
      { x: 0, y: 0, width: 64, height: 8, color: [0, 0, 1, 1] },
    ],
    { clear: [0, 0, 0, 1] },
  );
  if (stats.drawCalls !== 2) throw Error("Changing material must split the draw.");
  const pixel = await pixels(device, encoder, target);
  pixel(0, 32, [2, 64, 128]);
  pixel(63, 32, [253, 64, 128]);
  pixel(40, 4, [0, 0, 255]);
  batch.destroy();
  target.destroy();
}

export async function checkSpriteOverlay(device: GPUDevice) {
  const batch = new SpriteBatch(device, "rgba8unorm");
  const target = output(device);
  const encoder = device.createCommandEncoder();
  const view = target.createView();
  batch.render(
    encoder,
    view,
    64,
    64,
    [{ x: 0, y: 0, width: 64, height: 64, color: [0, 0, 1, 1] }],
    { clear: [0, 0, 0, 1] },
  );
  batch.render(encoder, view, 64, 64, [
    { x: 20, y: 20, width: 24, height: 24, color: [1, 0, 0, 1] },
  ]);
  const pixel = await pixels(device, encoder, target);
  pixel(4, 4, [0, 0, 255]);
  pixel(24, 24, [255, 0, 0]);
  batch.destroy();
  target.destroy();
}

export async function checkSpriteCapacity(device: GPUDevice) {
  const batch = new SpriteBatch(device, "rgba8unorm");
  const target = output(device);
  const counts = [1, 4096, 16];
  for (const count of counts) {
    const encoder = device.createCommandEncoder();
    const sprites = Array.from({ length: count }, (_, i) => ({
      x: i % 64,
      y: Math.floor(i / 64),
      width: 1,
      height: 1,
    }));
    const stats = batch.render(encoder, target.createView(), 64, 64, sprites, {
      clear: [0, 0, 0, 1],
    });
    const pixel = await pixels(device, encoder, target);
    if (stats.sprites !== count || stats.drawCalls !== 1)
      throw Error("Uniform atlas must batch across buffer growth.");
    pixel(63, 63, count === 4096 ? [255, 255, 255] : [0, 0, 0]);
  }
  batch.destroy();
  target.destroy();
}

export async function checkSpriteMask(device: GPUDevice) {
  const batch = new SpriteBatch(device, "rgba8unorm");
  const target = output(device);
  const texture = device.createTexture({
    size: [2, 1],
    format: "rgba8unorm",
    usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.TEXTURE_BINDING,
  });
  device.queue.writeTexture(
    { texture },
    new Uint8Array([255, 255, 255, 255, 0, 0, 0, 0]),
    {},
    [2, 1],
  );
  const encoder = device.createCommandEncoder();
  batch.render(
    encoder,
    target.createView(),
    64,
    64,
    [{ x: 0, y: 0, width: 64, height: 64, texture, mask: true, color: [0, 1, 1, 1] }],
    { clear: [0, 0, 0, 1] },
  );
  const pixel = await pixels(device, encoder, target);
  pixel(31, 32, [0, 131, 131]);
  batch.destroy();
  texture.destroy();
  target.destroy();
}

export async function checkSpriteLifecycle(device: GPUDevice) {
  const target = output(device);
  const batch = new SpriteBatch(device, "rgba8unorm");
  const encoder = device.createCommandEncoder();
  const render = (width: number) => batch.render(encoder, target.createView(), width, 64, []);
  let rejected = 0;
  try {
    render(0);
  } catch {
    rejected++;
  }
  render(64);
  device.queue.submit([encoder.finish()]);
  batch.destroy();
  try {
    batch.render(device.createCommandEncoder(), target.createView(), 64, 64, []);
  } catch {
    rejected++;
  }
  if (rejected !== 2) throw Error("Rendering with invalid sizes or destroyed resources must fail.");
  target.destroy();
}
