import type { Optional } from "@crystal/core";
import { onFrameAbort } from "@crystal/gpu";
import { timedPass } from "@crystal/graph";
import { type Memory, ResourceScope, textureBytes } from "@crystal/resources";
import { prepareMipmaps } from "@crystal/textures";
import type { SkyLayer } from "../index.ts";
import { bounded, type SkyOptions } from "../settings.ts";
import { curtainShader, fluxShader } from "./curtain.ts";

export interface AuroraOptions {
  /** Clockwise from north (-Z), in radians. */
  heading?: number;
  /** Distance in kilometres to the centre of the nearest arc. */
  offset?: number;
  steps?: number;
  speed?: number;
}

export function auroraSettings({
  heading = 0,
  offset = 208,
  steps = 68,
  speed = 1,
}: AuroraOptions = {}): Required<AuroraOptions> {
  if (!Number.isInteger(steps)) throw RangeError("Auroral steps must be an integer");
  return {
    heading: bounded(heading, -Math.PI, Math.PI),
    offset: bounded(offset, 12, 380),
    steps: bounded(steps, 12, 96),
    speed: bounded(speed, 0, 16),
  };
}

const paramBytes = 32;
export function auroraSize(width = 1536) {
  if (!Number.isInteger(width) || width % 4 !== 0 || width < 256 || width > 4096)
    throw RangeError("Expected a sky width divisible by four between 256 and 4096");
  const height = width / 4;
  const flux = {
    width: Math.ceil(width * 0.75),
    height: Math.ceil(width * 0.46875),
    format: "rgba8unorm" as const,
    mipLevelCount: 4,
  };
  const emission = { width, height, format: "rgba16float" as const };
  const vram = textureBytes(emission) + textureBytes(flux) + paramBytes;
  return { width, height, flux, emission, vram, ram: 2 * paramBytes };
}
type Size = ReturnType<typeof auroraSize>;
function pass(
  device: GPUDevice,
  label: string,
  code: string,
  resources: GPUBindingResource[],
  { width, height }: Size["flux"] | Size["emission"],
) {
  const module = device.createShaderModule({ code, label });
  const pipeline = device.createComputePipeline({ label, layout: "auto", compute: { module } });
  const group = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: resources.map((resource, binding) => ({ resource, binding })),
  });
  return (encoder: GPUCommandEncoder) => {
    const p = encoder.beginComputePass(timedPass(encoder, { label }));
    p.setPipeline(pipeline);
    p.setBindGroup(0, group);
    p.dispatchWorkgroups(Math.ceil(width / 8), Math.ceil(height / 8));
    p.end();
  };
}

function storage(device: GPUDevice, size: Size, memory?: Memory) {
  return ResourceScope.build((scope) => {
    const { vram, ram, emission, flux } = size;
    const ticket = memory?.reserve("Aurora", { vram, ram });
    scope.defer(() => ticket?.release(device.queue.onSubmittedWorkDone()));
    function image(
      label: string,
      { width, height, format }: Size["flux"] | Size["emission"],
      mipLevelCount = 1,
    ) {
      return scope.own(
        device.createTexture({
          label,
          format,
          mipLevelCount,
          size: { width, height },
          usage:
            GPUTextureUsage.STORAGE_BINDING |
            GPUTextureUsage.TEXTURE_BINDING |
            (mipLevelCount > 1 ? GPUTextureUsage.RENDER_ATTACHMENT : 0),
        }),
      );
    }
    const view = image("Upper sky", emission).createView();
    const field = image("Aurora flux", flux, flux.mipLevelCount);
    const buffer = scope.own(
      device.createBuffer({
        size: paramBytes,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.UNIFORM,
      }),
    );
    function build() {
      const sampler = device.createSampler({
        magFilter: "linear",
        minFilter: "linear",
        mipmapFilter: "linear",
      });
      const scatter = pass(
        device,
        "Aurora flux",
        fluxShader,
        [{ buffer }, field.createView({ mipLevelCount: 1 })],
        flux,
      );
      const filter = prepareMipmaps(device, field);
      const integrate = pass(
        device,
        "Aurora radiance",
        curtainShader,
        [{ buffer }, field.createView(), sampler, view],
        emission,
      );
      return { scatter, filter, integrate };
    }
    return { view, buffer, build };
  });
}

export class Aurora implements SkyLayer {
  private readonly device: GPUDevice;
  private readonly size: Size;
  private readonly storage: ReturnType<typeof storage>;
  private readonly data = new Float32Array(8);
  private readonly staged = new Float32Array(8);
  private readonly recorded = new WeakSet<GPUCommandEncoder>();
  private passes: Optional<ReturnType<typeof this.storage.build>>;
  private settings: Required<AuroraOptions>;
  private valid = false;
  private destroyed = false;
  private updates = 0;
  private fields = 0;
  readonly view: GPUTextureView;

  constructor(
    device: GPUDevice,
    { memory, width, ...settings }: AuroraOptions & { memory?: Memory; width?: number } = {},
  ) {
    this.device = device;
    this.size = auroraSize(width);
    if (this.size.width > device.limits.maxTextureDimension2D)
      throw RangeError("Aurora exceeds device texture limits");
    this.settings = auroraSettings(settings);
    this.storage = storage(device, this.size, memory);
    this.view = this.storage.view;
  }
  configure(options: AuroraOptions) {
    if (this.destroyed) throw Error("Aurora was destroyed");
    this.settings = auroraSettings({ ...this.settings, ...options });
  }
  update(
    encoder: GPUCommandEncoder,
    { time = 0, metersPerUnit = 1, position = [0, 0, 0] }: SkyOptions,
  ) {
    if (this.destroyed) throw Error("Aurora was destroyed");
    const { speed, heading, steps, offset } = this.settings;
    const unit = bounded(metersPerUnit, 1e-5, 1e5) * 0.001;
    const [x, y, z] = position;
    this.staged.set([
      x * unit,
      Math.max(0, y * unit),
      z * unit,
      time * speed,
      Math.sin(heading),
      Math.cos(heading),
      steps,
      offset,
    ]);
    if (!this.staged.every(Number.isFinite) || this.staged[1] > 80)
      throw RangeError("Invalid aurora observer");
    if (this.valid && this.staged.every((v, i) => this.data[i] === v)) return this.updates;
    if (this.recorded.has(encoder)) throw Error("Aurora accepts one observer per submission");
    this.recorded.add(encoder);
    this.passes ??= this.storage.build();
    onFrameAbort(encoder, () => {
      this.valid = false;
    });
    this.device.queue.writeBuffer(this.storage.buffer, 0, this.staged);
    if (!this.valid || this.staged[3] !== this.data[3] || this.staged[7] !== this.data[7]) {
      this.passes.scatter(encoder);
      this.passes.filter(encoder);
      this.fields++;
    }
    this.passes.integrate(encoder);
    this.data.set(this.staged);
    this.valid = true;
    return ++this.updates;
  }
  inspect() {
    const { width, height, ram, vram } = this.size;
    return {
      ...this.settings,
      width,
      height,
      ram: this.destroyed ? 0 : ram,
      vram: this.destroyed ? 0 : vram,
      valid: this.valid,
      fields: this.fields,
      updates: this.updates,
      destroyed: this.destroyed,
    };
  }
  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.valid = false;
    this.passes = undefined;
    this.storage.destroy();
  }
}
