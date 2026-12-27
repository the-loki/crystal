import { SpriteBatch } from "@crystal/2d";
import { digits, TextAtlas, UI } from "@crystal/2d/ui";
import { BudgetError, Memory } from "@crystal/resources";
import { instrumentPanel } from "./instruments.ts";

export async function checkInstruments(device: GPUDevice) {
  const memory = new Memory();
  const panel = instrumentPanel(device, memory);
  const target = device.createTexture({
    size: [2560, 1440],
    format: "rgba8unorm",
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  const read = device.createBuffer({
    size: 256 * 1440,
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
  });
  const sample = async (speed: number) => {
    const encoder = device.createCommandEncoder();
    const stats = panel.draw(encoder, target.createView(), speed);
    if (stats.drawCalls > 10) throw Error("A gauge redraw split the batch");
    encoder.copyTextureToBuffer(
      { texture: target, origin: [1280, 0] },
      { buffer: read, bytesPerRow: 256 },
      [1, 1440],
    );
    device.queue.submit([encoder.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const bytes = new Uint8Array(read.getMappedRange());
    let bright = 0;
    for (let y = 165; y < 480; y++) if (bytes[y * 256 + 1] > 176) bright++;
    read.unmap();
    return bright;
  };
  const stationary = await sample(0);
  const running = await sample(268);
  if (running - stationary < 8) throw Error("The illuminated rev counter did not follow the speed");
  for (const speed of [143, 257, 319, 338]) await sample(speed);
  const steady = memory.usage().vram.used;
  for (const speed of [0, 268, 319, 0]) await sample(speed);
  if (steady !== memory.usage().vram.used)
    throw Error("Changing speed allocated new capacity after warm-up");
  panel.destroy();
  target.destroy();
  read.destroy();
  await device.queue.onSubmittedWorkDone();
  if (memory.status().count) throw Error("Instrument resources survived teardown");
}

export async function checkTabularText(device: GPUDevice) {
  const atlas = new TextAtlas(device, 256, 1);
  const style = { font: "serif", size: 32, align: "right", cell: 24 } as const;
  for (let speed = 0; speed < 1000; speed++) {
    const run = digits(atlas, String(speed).padStart(3, "0"), 100, 40, style);
    for (const [i, sprite] of run.entries()) {
      if (sprite.x + sprite.width / 2 !== 40 + i * 24)
        throw Error("A changing numeral moved a digit cell");
    }
  }
  if (atlas.entries !== 10) throw Error("Changing numbers filled the atlas");
  const timer = digits(atlas, "5:28.9", 0, 0, { ...style, align: "left" });
  const last = timer.at(-1);
  if (!last || last.x + last.width / 2 !== 108)
    throw Error("Timer punctuation should use half a cell");
  const normal = atlas.label("Velocity", 0, 0, style);
  const fitted = atlas.label("Velocity", 80, 20, { ...style, maxWidth: 40 });
  if (
    fitted.width !== 40 ||
    fitted.x !== 40 ||
    fitted.height >= normal.height ||
    fitted.source?.x !== normal.source?.x
  )
    throw Error("Fit should scale both axes using the existing label texture");
  atlas.destroy();
}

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
  atlas.label("I", 0, 0, text);
  const controls = ui.sprites(atlas, 2);
  if (controls.length !== 2) throw Error("Expected one background and one label.");
  const reused = atlas.label("Play", 12, 12, { ...text, color: [1, 0, 0, 1] });
  if (atlas.entries !== 2 || !reused.source?.x || reused.source.x !== controls[1].source?.x)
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

function checkComposition(atlas: TextAtlas) {
  const single = (id: number) => atlas.label(id.toString().padStart(4, "0"), 0, 0, { size: 12 });
  for (let id = 0; id < 100; ++id) {
    try {
      single(id);
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      break;
    }
  }
  let calls = 0;
  const pair = atlas.compose(() => {
    calls++;
    return [single(1234), single(5678)];
  });
  if (calls !== 2 || pair[0].source?.x !== 0 || atlas.entries !== 2)
    throw Error("Evicted text survived recomposition");
  atlas.compose(() => {
    calls++;
    single(5678);
  });
  if (Number(calls) !== 3) throw Error("Cache hit retried composition");
  const failure = RangeError("Unrelated failure");
  try {
    atlas.compose(() => {
      throw failure;
    });
    throw Error("Unrelated exception swallowed");
  } catch (error) {
    if (error !== failure || atlas.entries !== 2)
      throw Error("Unrelated failure cleared the atlas");
  }
  let retries = 0;
  try {
    atlas.compose(() => {
      retries++;
      for (let id = 0; id < 100; ++id) single(id);
    });
    throw Error("Oversized frame silently replaced its earlier labels");
  } catch (error) {
    if (!(error instanceof RangeError) || retries !== 2) throw error;
  }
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
  checkComposition(atlas);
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
