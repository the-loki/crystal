import { SpriteBatch } from "@crystal/2d";
import { BudgetError, Memory } from "@crystal/resources";
import { TextAtlas, UI } from "@crystal/ui";

export async function checkUI(device: GPUDevice) {
  const atlas = new TextAtlas(device, 256, 2);
  const ui = new UI();
  const text = { size: 14, font: "sans-serif", weight: 700, color: [1, 1, 0, 1] } as const;
  ui.layout(
    {
      id: "root",
      direction: "overlay",
      children: [
        {
          id: "start",
          x: 4,
          y: 14,
          width: 56,
          height: 36,
          radius: 8,
          interactive: true,
          fill: [0, 0, 0.5, 1],
          label: "Play",
          text,
        },
      ],
    },
    { x: 0, y: 0, width: 64, height: 64 },
  );
  const controls = ui.sprites(atlas, 2);
  if (controls.length !== 2) throw Error("Expected one background and one label.");
  const reused = atlas.label("Play", 12, 12, { ...text, color: [1, 0, 0, 1] });
  if (atlas.entries !== 1 || reused.source?.x !== controls[1].source?.x)
    throw Error("Text color should reuse the same atlas region.");
  const target = device.createTexture({
    size: [64, 64],
    format: "rgba8unorm",
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  const batch = new SpriteBatch(device, "rgba8unorm");
  const encoder = device.createCommandEncoder();
  batch.render(encoder, target.createView(), 64, 64, controls, { clear: [0, 0, 0, 1] });
  const read = device.createBuffer({
    size: 64 * 256,
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
  });
  encoder.copyTextureToBuffer({ texture: target }, { buffer: read, bytesPerRow: 256 }, [64, 64]);
  device.queue.submit([encoder.finish()]);
  await read.mapAsync(GPUMapMode.READ);
  const image = new Uint8Array(read.getMappedRange());
  let ink = 0;
  for (let i = 0; i < image.length; i += 4) {
    if (image[i] < 100 || image[i + 1] < 100) continue;
    const x = (i / 4) % 64,
      y = Math.floor(i / 256);
    if (x < 10 || x > 54 || y < 18 || y > 46) throw Error("Text exceeded the centered control.");
    ink++;
  }
  if (ink < 24 || image[32 * 256 + 8 * 4 + 2] < 120)
    throw Error(`Missing button or glyphs, got ${ink} lit pixels.`);
  read.destroy();
  target.destroy();
  batch.destroy();
  atlas.destroy();
}

export async function checkTextAtlas(device: GPUDevice) {
  const atlas = new TextAtlas(device, 64, 1);
  atlas.label("a", 0, 0, { size: 12 });
  let rejected = 0;
  try {
    atlas.label("Too large", 0, 0, { size: 100 });
  } catch {
    rejected++;
  }
  if (atlas.entries !== 1) throw Error("A failed upload must leave cached regions intact.");
  atlas.clear();
  const replacement = atlas.label("b", 20, 20, { size: 12, align: "right" });
  if (replacement.x + replacement.width !== 20 || replacement.source?.x !== 0)
    throw Error("Text alignment or reset is incorrect.");
  atlas.destroy();
  try {
    atlas.label("c", 0, 0);
  } catch {
    rejected++;
  }
  if (rejected !== 2) throw Error("Invalid atlas writes must fail before submission.");
}

export async function checkTextMemory(device: GPUDevice) {
  const bytes = 128 * 128 * 4;
  for (const low of [new Memory({ ram: bytes - 1 }), new Memory({ vram: bytes - 1 })]) {
    let failed = false;
    try {
      new TextAtlas(device, 128, 1, low).destroy();
    } catch (error) {
      if (!(error instanceof BudgetError)) throw error;
      failed = true;
    }
    if (!failed || low.status().count) throw Error("Text atlas initialization failed to unwind");
  }
  const memory = new Memory({ ram: bytes, vram: bytes });
  const atlas = new TextAtlas(device, 128, 1, memory);
  atlas.label("Star", 0, 0);
  atlas.clear();
  if (memory.status().ram.used !== bytes || memory.status().vram.used !== bytes)
    throw Error("Clearing glyphs must retain both atlas surfaces");
  atlas.destroy();
  atlas.destroy();
  if (memory.status().ram.used || memory.status().vram.pending !== bytes)
    throw Error("Expected only outstanding texture work");
  await device.queue.onSubmittedWorkDone();
  if (memory.status().count) throw Error("Text atlas leaked memory");
}
