import { SpriteBatch, SpriteTextures } from "@crystal/2d";
import { iconAtlas, VectorPaint } from "@crystal/2d/vector";
import { BudgetError, Memory } from "@crystal/resources";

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

export async function checkVectorIcons(device: GPUDevice) {
  const memory = new Memory();
  const textures = new SpriteTextures(device, memory);
  const atlas = iconAtlas(textures, {
    shield: "M1 1 H23 V12 Q23 19 12 23 Q1 19 1 12 Z",
    bend: (ctx) => {
      ctx.fillStyle = "#33ccff";
      ctx.beginPath();
      ctx.moveTo(1, 2);
      ctx.bezierCurveTo(1, 23, 23, 1, 23, 22);
      ctx.lineTo(1, 22);
      ctx.fill();
    },
  });
  const batch = new SpriteBatch(device, "rgba8unorm");
  const target = output(device);
  const encoder = device.createCommandEncoder();
  const stats = batch.render(
    encoder,
    target.createView(),
    64,
    64,
    [atlas.icon("bend", 32, 0), { ...atlas.icon("shield", 0, 0), color: [1, 0, 0, 1] }],
    { clear: [0, 0, 0, 1] },
  );
  if (stats.drawCalls !== 1) throw Error("Atlas icons must be batchable");
  const at = await pixels(device, encoder, target);
  at(12, 10, [255, 0, 0, 255]);
  at(0, 23, [0, 0, 0, 255]);
  at(41, 18, [51, 204, 255, 255]);
  at(48, 3, [0, 0, 0, 255]);
  if (memory.status().ram.used || !memory.status().vram.used)
    throw Error("Expected a retained GPU icon atlas");
  textures.release(atlas.texture);
  await device.queue.onSubmittedWorkDone();
  if (memory.status().count) throw Error("Retained a released icon atlas");
  batch.destroy();
  target.destroy();
}

export async function checkGradients(device: GPUDevice) {
  const batch = new SpriteBatch(device, "rgba8unorm");
  const paint = new VectorPaint(batch);
  const target = output(device);
  const encoder = device.createCommandEncoder();
  const from = [1, 0, 0, 1] as const,
    to = [0, 1, 0, 0] as const;
  const rect = { x: 0, y: 0, width: 32, height: 32 };
  const result = batch.render(
    encoder,
    target.createView(),
    64,
    64,
    [
      paint.gradient(rect, from, to),
      paint.gradient({ ...rect, x: 32 }, from, to, "vertical"),
      paint.gradient({ ...rect, y: 32 }, from, to, "radial"),
      paint.arc({ x: 48, y: 48, radius: 10, start: 0, sweep: Math.PI * 2, thickness: 10, from }),
    ],
    { clear: [0, 0, 0, 1] },
  );
  if (result.drawCalls !== 1) throw Error("Expected ramps and rings on one pipeline");
  const at = await pixels(device, encoder, target);
  at(15, 8, [68, 64, 0, 255]);
  at(40, 15, [68, 64, 0, 255]);
  at(0, 32, [0, 0, 0, 255]);
  at(15, 47, [233, 11, 0, 255]);
  at(48, 48, [255, 0, 0, 255]);
  target.destroy();
  batch.destroy();
}

export async function checkGauges(device: GPUDevice) {
  const batch = new SpriteBatch(device, "rgba8unorm");
  const paint = new VectorPaint(batch);
  const target = output(device);
  const encoder = device.createCommandEncoder();
  const red = [1, 0, 0, 1] as const,
    blue = [0, 0, 1, 1] as const;
  const base = { x: 32, y: 32, radius: 30, thickness: 8, start: 0, sweep: Math.PI, from: red };
  const result = batch.render(
    encoder,
    target.createView(),
    64,
    64,
    [
      paint.arc({ ...base, to: blue, progress: 0.75 }),
      paint.arc({ ...base, sweep: -Math.PI, segments: 2, gap: 0.3 }),
      paint.arc({ ...base, radius: 16, sweep: Math.PI * 2, from: blue }),
    ],
    { clear: [0, 0, 0, 1] },
  );
  if (result.drawCalls !== 1 || result.sprites !== 3) throw Error("Three GPU rings need one draw");
  const at = await pixels(device, encoder, target);
  at(32, 32, [0, 0, 0, 255]);
  at(32, 44, [0, 0, 255, 255]);
  at(32, 20, [0, 0, 255, 255]);
  at(32, 56, [129, 0, 126, 255]);
  at(8, 40, [0, 0, 0, 255]);
  at(14, 14, [255, 0, 0, 255]);
  at(32, 6, [0, 0, 0, 255]);
  batch.destroy();
  target.destroy();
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

function rejectsBudget(run: () => void) {
  try {
    run();
  } catch (error) {
    if (error instanceof BudgetError) return;
    throw error;
  }
  throw Error("Deleted or accepted a sprite allocation outside its budget");
}

export async function checkSpriteMemory(device: GPUDevice) {
  const format = "rgba8unorm";
  rejectsBudget(() => new SpriteBatch(device, format, "linear", new Memory({ vram: 3 })).destroy());
  const memory = new Memory({ ram: 128, vram: 132 });
  const batch = new SpriteBatch(device, format, "linear", memory);
  const target = output(device),
    view = target.createView();
  const single = { x: 0, y: 0, width: 64, height: 64 };
  const first = device.createCommandEncoder();
  batch.render(first, view, 64, 64, [single]);
  device.queue.submit([first.finish()]);
  if (memory.status().ram.used !== 128 || memory.status().vram.used !== 132)
    throw Error("Small draws failed to fit an exact budget");
  const second = device.createCommandEncoder();
  rejectsBudget(() => batch.render(second, view, 64, 64, [single, single]));
  batch.render(second, view, 64, 64, [{ ...single, color: [1, 0, 0, 1] }]);
  const pixel = await pixels(device, second, target);
  pixel(20, 20, [255, 0, 0]);
  batch.destroy();
  batch.destroy();
  target.destroy();
  if (memory.status().ram.used || memory.status().vram.pending !== 132)
    throw Error("GPU work stopped counting before completion");
  await device.queue.onSubmittedWorkDone();
  if (memory.status().count) throw Error("Failed growth left a reservation");
}

export async function checkSpriteShrink(device: GPUDevice) {
  const memory = new Memory();
  const batch = new SpriteBatch(device, "rgba8unorm", "nearest", memory);
  const target = output(device),
    view = target.createView();
  const single = { x: 0, y: 0, width: 1, height: 1 };
  const many = Array.from({ length: 2048 }, () => single);
  const draw = (rows: typeof many, passes = 1) => {
    const encoder = device.createCommandEncoder();
    for (let i = 0; i < passes; i++) batch.render(encoder, view, 64, 64, rows);
    device.queue.submit([encoder.finish()]);
  };
  draw(many, 2);
  const peak = memory.status();
  if (peak.vram.used !== 2 * 128 * many.length + 4 || peak.ram.used !== 128 * many.length)
    throw Error("Encoder passes need separate GPU slots and a shared CPU upload");
  for (let i = 0; i < 5; i++) draw([single]);
  if (memory.status().vram.used !== peak.vram.used) throw Error("Resized on a short lull");
  for (let i = 0; i < 30; i++) draw([single]);
  await device.queue.onSubmittedWorkDone();
  const quiet = memory.status();
  if (quiet.vram.used > 16388 || quiet.ram.used > 16384)
    throw Error("Kept a burst-sized buffer after the scene settled");
  batch.destroy();
  target.destroy();
  await device.queue.onSubmittedWorkDone();
  if (memory.status().count) throw Error("Stale sprite buffers survived destruction");
}

export async function checkPaintedTextures(device: GPUDevice) {
  const bytes = 32 * 24 * 4;
  const memory = new Memory({ ram: bytes, vram: 2 * bytes });
  const gallery = new SpriteTextures(device, memory);
  let draws = 0;
  function paint(ctx: OffscreenCanvasRenderingContext2D) {
    if (memory.status().ram.pinned !== bytes)
      throw Error("Canvas memory was not reserved before painting");
    ctx.fillStyle = "red";
    ctx.fillRect(0, 0, 16, 24);
    ctx.fillStyle = "#00ff0080";
    ctx.fillRect(16, 0, 16, 24);
    draws++;
  }
  const failed = Error("Missing glyph");
  try {
    gallery.paint("Broken sign", 32, 24, () => {
      throw failed;
    });
  } catch (error) {
    if (error !== failed) throw error;
  }
  if (memory.status().count) throw Error("A failed source retained its budget");
  const red = gallery.paint("Red sign", 32, 24, paint);
  gallery.paint("Second sign", 32, 24, paint, "rgba8unorm-srgb");
  rejectsBudget(() => gallery.paint("Too many signs", 32, 24, paint));
  if (draws !== 2 || memory.status().ram.used || memory.status().vram.used !== bytes * 2)
    throw Error("Texture upload held onto a staging surface or painted before checking space");
  const target = output(device);
  const encoder = device.createCommandEncoder();
  const batch = new SpriteBatch(device, "rgba8unorm");
  batch.render(encoder, target.createView(), 64, 64, [
    { texture: red, x: 0, y: 0, width: 64, height: 64 },
  ]);
  const pixel = await pixels(device, encoder, target);
  pixel(1, 1, [255, 0, 0, 255]);
  pixel(48, 16, [0, 128, 0, 128]);
  gallery.release(red);
  gallery.release(red);
  if (memory.status().vram.pending !== bytes) throw Error("Wrong texture retired");
  await device.queue.onSubmittedWorkDone();
  if (memory.status().vram.used !== bytes) throw Error("The second texture was released too early");
  gallery.destroy();
  gallery.destroy();
  batch.destroy();
  target.destroy();
  await device.queue.onSubmittedWorkDone();
  if (memory.status().count) throw Error("Texture storage leaked");
}
