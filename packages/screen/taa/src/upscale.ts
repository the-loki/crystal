import type { Optional } from "@crystal/core";
import type { TemporalInputs } from "@crystal/renderer";
import { type Memory, textureBytes } from "@crystal/resources";
import { reconstruct } from "./reconstruct.ts";
import { TemporalView } from "./view.ts";

type Size = Pick<GPUTexture, "width" | "height">;
function dimensions(device: GPUDevice, width: number, height: number) {
  if (
    ![width, height].every(
      (n) => Number.isInteger(n) && n > 0 && n <= device.limits.maxTextureDimension2D,
    )
  )
    throw RangeError("Invalid temporal dimensions");
}

function phases({ width: w, height: h }: Size, { width, height }: Size) {
  // Permit rounding either input dimension by up to a pixel.
  if (w > width || h > height || Math.abs(w * height - h * width) > Math.max(width, height))
    throw RangeError("Expected proportional upscaling dimensions");
  return Math.min(64, 2 * Math.ceil((4 * width * height) / (w * h)));
}

function halton(i: number, base: number) {
  let value = 0,
    weight = 1;
  while (i > 0) {
    weight /= base;
    value += (i % base) * weight;
    i = Math.floor(i / base);
  }
  return value;
}

// One visit to each row and column. Alternate X halves and interleave quadrants
// to avoid consecutive misses on pixel-centered diagonals at double resolution.
const strata = [
  [2, 18],
  [24, 3],
  [9, 30],
  [21, 14],
  [6, 20],
  [28, 29],
  [13, 2],
  [20, 19],
  [7, 15],
  [25, 16],
  [10, 10],
  [23, 31],
  [5, 5],
  [29, 13],
  [12, 23],
  [22, 0],
  [11, 17],
  [27, 9],
  [1, 24],
  [17, 4],
  [4, 28],
  [26, 21],
  [0, 7],
  [19, 26],
  [15, 8],
  [30, 25],
  [8, 1],
  [16, 22],
  [3, 12],
  [18, 11],
  [14, 27],
  [31, 6],
];

function scene(device: GPUDevice, memory: Optional<Memory>, width: number, height: number) {
  const format = "rgba16float";
  const bytes = textureBytes({ width, height, format });
  const reservation = memory?.reserve("TSR source", { vram: bytes });
  let created: Optional<GPUTexture>;
  try {
    const texture = device.createTexture({
      label: "TSR source",
      size: [width, height],
      format,
      usage:
        GPUTextureUsage.RENDER_ATTACHMENT |
        GPUTextureUsage.TEXTURE_BINDING |
        GPUTextureUsage.COPY_SRC |
        GPUTextureUsage.COPY_DST,
    });
    created = texture;
    const view = texture.createView();
    return {
      texture,
      view,
      bytes,
      destroy() {
        texture.destroy();
        reservation?.release(device.queue.onSubmittedWorkDone());
      },
    };
  } catch (error) {
    created?.destroy();
    reservation?.release();
    throw error;
  }
}

export class TemporalUpscaler extends TemporalView {
  private sourceImage: Optional<ReturnType<typeof scene>>;

  constructor(device: GPUDevice, options: { memory?: Memory } = {}) {
    super(device, options.memory, "TSR", reconstruct);
  }

  source(width: number, height: number) {
    this.active();
    const prior = this.sourceImage;
    if (prior?.texture.width === width && prior.texture.height === height) return prior.view;
    dimensions(this.device, width, height);
    this.sourceImage = scene(this.device, this.memory, width, height);
    prior?.destroy();
    return this.sourceImage.view;
  }

  sourceTexture() {
    this.active();
    if (!this.sourceImage) throw Error("No upscaling source");
    return this.sourceImage.texture;
  }

  jitter(
    renderWidth: number,
    renderHeight: number,
    width: number,
    height: number,
  ): TemporalInputs["jitter"] {
    this.active();
    dimensions(this.device, renderWidth, renderHeight);
    dimensions(this.device, width, height);
    const period = phases({ width: renderWidth, height: renderHeight }, { width, height });
    const i = this.phase % period;
    if (period === strata.length) {
      const [x, y] = strata[i];
      return [(x + 0.5) / period - 0.5, (y + 0.5) / period - 0.5];
    }
    const sign = i % 2 ? -1 : 1;
    const pair = 1 + Math.floor(i / 2);
    return [sign * (0.5 * halton(pair, 2) - 0.5), sign * (halton(pair, 3) - 0.5)];
  }

  resolveTo(
    encoder: GPUCommandEncoder,
    color: GPUTexture,
    inputs: TemporalInputs,
    output: GPUTexture,
    options: { reactive?: GPUTexture } = {},
  ) {
    this.active();
    let count: number;
    try {
      if (color === output) throw RangeError("Upscaling source and target must be separate");
      count = phases(color, output);
    } catch (error) {
      this.invalidate("error");
      throw error;
    }
    this.encode(encoder, color, inputs, output, count, options.reactive);
  }

  override inspect() {
    return { ...super.inspect(), ...this.scaleInfo(), sourceBytes: this.sourceImage?.bytes ?? 0 };
  }

  override destroy() {
    this.sourceImage?.destroy();
    this.sourceImage = undefined;
    super.destroy();
  }
}
