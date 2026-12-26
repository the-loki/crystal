import type { Optional } from "@crystal/core";
import { onFrameAbort } from "@crystal/gpu";
import type { IndirectLight, Vec3 } from "@crystal/renderer";
import type { Memory } from "@crystal/resources";
import type { EnvironmentProbe } from "./index.ts";
import { illumination } from "./light.ts";
import {
  canReuse,
  controls,
  type LocalCache,
  type LocalReflectionFrame,
  type LocalReflectionOptions,
  type LocalReflectionSettings,
  localReflectionSize,
  pack,
  reflectionSettings,
} from "./local-data.ts";
import { allocateCapture } from "./local-gpu.ts";
import { localOverlay } from "./local-wgsl.ts";
import { type ProbeSample, readPixel } from "./texture.ts";

export {
  type LocalReflectionFrame,
  type LocalReflectionOptions,
  type LocalReflectionSettings,
  localReflectionSize,
};

export class LocalReflections implements IndirectLight {
  readonly layout;
  readonly wgsl = illumination(localOverlay);
  private readonly storage;
  private readonly device: GPUDevice;
  private readonly memory: Optional<Memory>;
  private readonly sky: EnvironmentProbe;
  private readonly size;
  private data: Float32Array<ArrayBuffer>;
  private settings = reflectionSettings();
  private entries: Optional<readonly GPUBindGroupEntry[]>;
  private last: Optional<WeakRef<GPUCommandEncoder>>;
  private position: Vec3 = [0, 0, 0];
  private cache: Optional<LocalCache>;
  private uploads = 0;
  private captures = 0;
  private instances = 0;
  private omitted = 0;
  private triangles = 0;
  private valid = false;
  private dirty = true;
  private destroyed = false;
  constructor(device: GPUDevice, sky: EnvironmentProbe, options: LocalReflectionOptions = {}) {
    this.size = localReflectionSize(options);
    this.device = device;
    this.memory = options.memory;
    this.sky = sky;
    const visibility = GPUShaderStage.FRAGMENT;
    this.layout = [
      ...sky.layout,
      { binding: 22, visibility, texture: { viewDimension: "cube" as const } },
      { binding: 23, visibility, buffer: { type: "uniform" as const } },
    ];
    this.storage = allocateCapture(device, this.size, this.memory);
    this.data = new Float32Array(this.size.ram / 4);
  }
  private active() {
    if (this.destroyed) throw Error("Local reflections were destroyed");
  }
  bindings() {
    this.active();
    if (!this.valid) throw Error("Capture local radiance before rendering");
    const sky = this.sky.bindings();
    this.entries ??= [...sky, ...this.storage.entries];
    return this.entries;
  }
  configure(settings: LocalReflectionSettings = {}) {
    this.active();
    this.settings = reflectionSettings(settings);
    this.cache = undefined;
    this.dirty = true;
  }
  invalidate() {
    this.active();
    this.cache = undefined;
    this.dirty = true;
  }
  private abort = () => {
    this.captures--;
    this.valid = false;
    this.cache = undefined;
    this.dirty = true;
  };
  capture(encoder: GPUCommandEncoder, frame: LocalReflectionFrame) {
    this.active();
    if (this.last?.deref() === encoder) throw Error("Each capture needs a separate submission");
    const { staticRevision: revision, batches, position } = frame;
    if (revision !== undefined && (!Number.isSafeInteger(revision) || revision < 0))
      throw RangeError("Invalid reflection revision");
    controls(this.data, frame, this.settings);
    const margin = revision === undefined ? 0 : Math.min(6, this.settings.range * 0.125);
    const reuse = this.cache && canReuse(this.device, this.cache, frame);
    const cached = reuse ? this.cache : undefined;
    const draw = cached ?? pack(this.device, this.data, frame, this.settings.range + margin);
    this.last = new WeakRef(encoder);
    this.valid = false;
    this.cache = undefined;
    this.storage.record(encoder, this.data, draw.draws, "bytes" in draw ? draw.bytes : 0);
    if ("instances" in draw) {
      this.instances = draw.instances;
      this.omitted = draw.omitted;
      this.triangles = draw.triangles;
      this.uploads++;
    }
    if (revision !== undefined)
      this.cache = cached ?? {
        revision,
        batches: new WeakRef(batches),
        origin: [...position],
        margin,
        draws: draw.draws,
      };
    this.valid = true;
    this.dirty = false;
    this.captures++;
    this.position = [...position];
    onFrameAbort(encoder, this.abort);
  }
  needsCapture(position: Vec3, threshold: number) {
    this.active();
    if (
      !Number.isFinite(threshold) ||
      threshold < 0 ||
      !position.every(Number.isFinite) ||
      position.length !== 3
    )
      throw RangeError("Invalid capture threshold or position");
    const [x, y, z] = this.position;
    return (
      this.dirty ||
      !this.valid ||
      Math.hypot(x - position[0], y - position[1], z - position[2]) >= threshold
    );
  }
  inspect() {
    return {
      ...this.size,
      settings: { ...this.settings },
      position: [...this.position],
      instances: this.instances,
      omitted: this.omitted,
      triangles: this.triangles,
      captures: this.captures,
      uploads: this.uploads,
      valid: this.valid,
      dirty: this.dirty,
      destroyed: this.destroyed,
    };
  }
  async sample(point: Omit<ProbeSample, "map">) {
    this.active();
    if (!this.valid) throw Error("Capture local radiance before sampling");
    return readPixel(this.device, this.storage.texture, point, this.memory);
  }
  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.cache = undefined;
    this.valid = false;
    this.data = new Float32Array(0);
    this.storage.destroy();
  }
}
