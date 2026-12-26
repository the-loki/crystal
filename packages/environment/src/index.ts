import type { Optional } from "@crystal/core";
import { onFrameAbort } from "@crystal/gpu";
import type { IndirectLight } from "@crystal/renderer";
import type { Memory } from "@crystal/resources";
import { convolution } from "./bake.ts";
import { type ProbeOptions, type ProbeSettings, parameters, probeSize } from "./config.ts";
import { bindings, layout, lighting } from "./light.ts";
import { allocate, type ProbeSample, read } from "./texture.ts";

export {
  type ProbeBox,
  type ProbeOptions,
  type ProbeSettings,
  type ProbeSize,
  probeSize,
} from "./config.ts";
export type { ProbeSample } from "./texture.ts";

export class EnvironmentProbe implements IndirectLight {
  readonly layout = layout();
  readonly wgsl = lighting;
  private readonly entries;
  private settings: ProbeSettings = {};
  private readonly device: GPUDevice;
  private readonly memory: Optional<Memory>;
  private readonly size;
  private readonly storage;
  private readonly bake;
  private revision = 0;
  private source: Optional<WeakRef<GPUTexture>>;
  private bakes = 0;
  private destroyed = false;
  private dirty = false;
  constructor(device: GPUDevice, options: ProbeOptions = {}) {
    this.device = device;
    this.memory = options.memory;
    this.size = probeSize(options);
    this.storage = allocate(device, this.size, this.memory);
    try {
      this.entries = bindings(this.storage.maps, this.storage.controls);
      this.configure();
      this.bake = convolution(device, this.storage.maps, this.size);
    } catch (error) {
      this.storage.destroy();
      throw error;
    }
  }
  configure(settings: ProbeSettings = {}) {
    this.active();
    const values = parameters(settings);
    this.device.queue.writeBuffer(this.storage.controls, 0, values);
    this.settings = structuredClone(settings);
  }
  bindings() {
    this.active();
    if (!this.source) throw Error("Prepare the environment before rendering");
    return this.entries;
  }
  private active() {
    if (this.destroyed) throw Error("Environment probe was destroyed");
  }
  private readonly abort = () => {
    this.source = undefined;
    this.bakes--;
  };
  invalidate() {
    this.active();
    this.dirty = true;
  }
  update(encoder: GPUCommandEncoder, source: GPUTexture, revision = 0) {
    this.active();
    if (!Number.isSafeInteger(revision) || revision < 0)
      throw RangeError("Invalid panorama revision");
    if (!this.dirty && this.source?.deref() === source && this.revision === revision) return false;
    if (
      source.dimension !== "2d" ||
      source.depthOrArrayLayers !== 1 ||
      source.sampleCount !== 1 ||
      !(source.usage & GPUTextureUsage.TEXTURE_BINDING) ||
      ![
        "rgba16float",
        "rgba8unorm",
        "rgba8unorm-srgb",
        "bgra8unorm",
        "bgra8unorm-srgb",
        "rg11b10ufloat",
        "rgb9e5ufloat",
      ].includes(source.format)
    )
      throw RangeError("Expected a filterable RGB panorama");
    this.bake(encoder, source, this.bakes === 0);
    this.revision = revision;
    this.source = new WeakRef(source);
    this.bakes++;
    this.dirty = false;
    onFrameAbort(encoder, this.abort);
    return true;
  }
  inspect() {
    return {
      ...this.size,
      settings: structuredClone(this.settings),
      revision: this.revision,
      bakes: this.bakes,
      dirty: this.dirty,
      residentBytes: this.destroyed ? 0 : this.size.bytes,
      valid: !!this.source,
      destroyed: this.destroyed,
    };
  }
  async sample(point: ProbeSample) {
    this.active();
    if (!this.source) throw Error("Bake a panorama before sampling");
    return read(this.device, this.storage.maps, point, this.memory);
  }
  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.source = undefined;
    this.storage.destroy();
  }
}
