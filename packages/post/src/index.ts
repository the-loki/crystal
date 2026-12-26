import type { Optional } from "@crystal/core";
import { plan, programs } from "./graph.ts";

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

function controls(options: PostOptions) {
  const {
    bloom = 0,
    threshold = 0.72,
    exposure = 1,
    saturation = 1,
    contrast = 1,
    temperature = 0,
    vignette = 0,
    antialias = false,
    sharpness = 0,
    upscale = false,
  } = options;
  const values = new Float32Array([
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
    threshold > 1
  )
    throw RangeError("Invalid post-processing controls");
  return values;
}

function canvas(device: GPUDevice, format: GPUTextureFormat, width: number, height: number) {
  if (
    ![width, height].every(
      (n) => Number.isInteger(n) && n >= 1 && n <= device.limits.maxTextureDimension2D,
    )
  )
    throw RangeError("Invalid scene dimensions");
  const srgb = format.endsWith("-srgb") ? format : (`${format}-srgb` as GPUTextureFormat);
  const texture = device.createTexture({
    label: "Post scene",
    size: [width, height],
    format,
    viewFormats: [srgb],
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT,
  });
  return {
    texture,
    attachment: texture.createView(),
    sample: texture.createView({ format: srgb }),
  };
}

export class PostProcessor {
  private readonly device: GPUDevice;
  private readonly format: GPUTextureFormat;
  private readonly gpu: ReturnType<typeof programs>;
  private graph: Optional<ReturnType<typeof plan>>;
  private scene: Optional<ReturnType<typeof canvas>>;
  private destroyed = false;

  constructor(device: GPUDevice, format: GPUTextureFormat) {
    if (!/^(bgra|rgba)8unorm(-srgb)?$/.test(format))
      throw RangeError("Expected an 8-bit RGBA or BGRA display format");
    this.device = device;
    this.format = format;
    this.gpu = programs(device, format);
  }
  source(width: number, height: number): GPUTextureView {
    if (this.destroyed) throw Error("Post processor was destroyed");
    const texture = this.scene?.texture;
    if (texture?.width !== width || texture.height !== height) {
      this.scene = canvas(this.device, this.format, width, height);
      this.graph?.destroy();
      this.graph = undefined;
      texture?.destroy();
    }
    if (!this.scene) throw Error("No scene texture");
    return this.scene.attachment;
  }

  render(encoder: GPUCommandEncoder, target: GPUTextureView, options: PostOptions = {}) {
    if (this.destroyed) throw Error("Post processor was destroyed");
    if (!this.scene || target === this.scene.attachment)
      throw Error("Expected separate scene and output views");
    this.device.queue.writeBuffer(this.gpu.uniform, 0, controls(options));
    const enabled = (options.bloom ?? 0) > 0;
    if (this.graph?.enabled !== enabled) {
      this.graph?.destroy();
      this.graph = plan(this.device, this.gpu, this.scene.sample, this.scene.texture, enabled);
    }
    this.graph.run({ encoder, target });
  }
  inspect() {
    return this.graph?.inspect() ?? { passes: [], culled: [] };
  }
  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.gpu.uniform.destroy();
    this.graph?.destroy();
    this.scene?.texture.destroy();
  }
}
