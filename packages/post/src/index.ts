import type { Optional } from "@crystal/core";
import type { Memory, Reservation } from "@crystal/resources";
import { plan, programs } from "./graph.ts";
import { targets } from "./targets.ts";

export interface PostOptions {
  bloom?: number;
  threshold?: number;
  exposure?: number;
  saturation?: number;
  contrast?: number;
  temperature?: number;
  vignette?: number;
  antialias?: boolean;
  sharpness?: number;
  upscale?: boolean;
}

function controls(options: PostOptions, values: Float32Array<ArrayBuffer>, hdr: boolean) {
  const {
    bloom = 0,
    threshold = hdr ? 1 : 0.72,
    exposure = 1,
    saturation = 1,
    contrast = 1,
    temperature = 0,
    vignette = 0,
    antialias = false,
    sharpness = 0,
    upscale = false,
  } = options;
  values.set([
    exposure,
    saturation,
    contrast,
    temperature,
    Number(antialias),
    sharpness,
    Number(upscale),
    0,
    bloom,
    threshold,
    vignette,
    0,
  ]);
  if (
    !values.every(Number.isFinite) ||
    Math.min(exposure, saturation, contrast, vignette) < 0 ||
    Math.abs(temperature) > 1 ||
    vignette > 1 ||
    sharpness < 0 ||
    sharpness > 1 ||
    bloom < 0 ||
    threshold < 0 ||
    (!hdr && threshold > 1)
  )
    throw RangeError("Invalid post-processing controls");
  return values;
}

function canvas(
  device: GPUDevice,
  format: GPUTextureFormat,
  width: number,
  height: number,
  memory?: Memory,
) {
  if (
    ![width, height].every(
      (n) => Number.isInteger(n) && n >= 1 && n <= device.limits.maxTextureDimension2D,
    )
  )
    throw RangeError("Invalid scene dimensions");
  const sample =
    format === "rgba16float" || format.endsWith("-srgb")
      ? format
      : (`${format}-srgb` as GPUTextureFormat);
  const label = "Post scene";
  const group = targets(device, memory, label, [
    {
      label,
      width,
      height,
      format,
      viewFormats: sample === format ? [] : [sample],
      readable: true,
    },
  ]);
  const texture = group.textures[0];
  try {
    return {
      texture,
      attachment: texture.createView(),
      sample: texture.createView({ format: sample }),
      destroy: group.destroy,
    };
  } catch (error) {
    group.destroy();
    throw error;
  }
}

export class PostProcessor {
  private readonly device: GPUDevice;
  readonly sceneFormat: GPUTextureFormat;
  private readonly gpu: ReturnType<typeof programs>;
  private graph: Optional<ReturnType<typeof plan>>;
  private scene: Optional<ReturnType<typeof canvas>>;
  private destroyed = false;
  private readonly memory: Optional<Memory>;
  private readonly reservation: Optional<Reservation>;
  private readonly values: Float32Array<ArrayBuffer>;

  constructor(
    device: GPUDevice,
    format: GPUTextureFormat,
    options: { memory?: Memory; hdr?: boolean } = {},
  ) {
    if (!/^(bgra|rgba)8unorm(-srgb)?$/.test(format))
      throw RangeError("Expected an 8-bit RGBA or BGRA display format");
    this.device = device;
    this.sceneFormat = options.hdr ? "rgba16float" : format;
    this.memory = options.memory;
    this.reservation = this.memory?.reserve("Post settings", { ram: 48, vram: 48 });
    try {
      this.values = new Float32Array(12);
      this.gpu = programs(device, format, options.hdr ?? false);
    } catch (error) {
      this.reservation?.release();
      throw error;
    }
  }
  source(width: number, height: number): GPUTextureView {
    if (this.destroyed) throw Error("Post processor was destroyed");
    const texture = this.scene?.texture;
    if (texture?.width !== width || texture.height !== height) {
      const previous = this.scene;
      this.scene = canvas(this.device, this.sceneFormat, width, height, this.memory);
      this.graph?.destroy();
      this.graph = undefined;
      previous?.destroy();
    }
    if (!this.scene) throw Error("No scene texture");
    return this.scene.attachment;
  }

  sourceTexture(): GPUTexture {
    if (this.destroyed || !this.scene) throw Error("No scene texture");
    return this.scene.texture;
  }

  render(encoder: GPUCommandEncoder, target: GPUTextureView, options: PostOptions = {}) {
    if (this.destroyed) throw Error("Post processor was destroyed");
    if (!this.scene || target === this.scene.attachment)
      throw Error("Expected separate scene and output views");
    this.device.queue.writeBuffer(
      this.gpu.uniform,
      0,
      controls(options, this.values, this.sceneFormat === "rgba16float"),
    );
    const enabled = (options.bloom ?? 0) > 0;
    if (this.graph?.enabled !== enabled) {
      const previous = this.graph;
      this.graph = plan(
        this.device,
        this.gpu,
        this.scene.sample,
        this.scene.texture,
        enabled,
        this.memory,
      );
      previous?.destroy();
    }
    this.graph.run({ encoder, target });
  }
  inspect() {
    return (
      this.graph?.inspect() ?? {
        passes: [],
        culled: [],
        transients: { vram: 0, saved: 0, physical: 0, slots: [] },
      }
    );
  }
  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.gpu.uniform.destroy();
    this.graph?.destroy();
    this.scene?.destroy();
    this.reservation?.release(this.device.queue.onSubmittedWorkDone());
  }
}
