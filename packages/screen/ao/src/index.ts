import type { Optional } from "@crystal/core";
import { onFrameAbort } from "@crystal/gpu";
import type { ScreenInputs } from "@crystal/renderer";
import type { Memory, Reservation } from "@crystal/resources";
import { inputs, type OcclusionOptions, pack, parameterBytes, settings } from "./frame.ts";
import { allocate, bind, type Field, type Programs, programs, sample } from "./gpu.ts";

export type { OcclusionOptions } from "./frame.ts";

export class AmbientOcclusion {
  private readonly device: GPUDevice;
  private readonly memory: Optional<Memory>;
  private readonly params: GPUBuffer;
  private readonly reservation: Optional<Reservation>;
  private readonly data = new Float32Array(parameterBytes / 4);
  private readonly programs: Programs;
  private readonly targets = new WeakMap<GPUTexture, GPUTextureView>();
  private readonly recorded = new WeakSet<GPUCommandEncoder>();
  private binding: Optional<ReturnType<typeof bind>>;
  private field: Optional<Field>;
  private active: Optional<Required<OcclusionOptions>>;
  private destroyed = false;

  constructor(device: GPUDevice, { memory }: { memory?: Memory } = {}) {
    this.device = device;
    this.memory = memory;
    this.reservation = memory?.reserve("AO parameters", {
      ram: parameterBytes,
      vram: parameterBytes,
    });
    try {
      this.programs = programs(device);
      this.params = device.createBuffer({
        label: "AO parameters",
        size: parameterBytes,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      });
    } catch (error) {
      this.reservation?.release();
      throw error;
    }
  }

  private readonly abort = () => {
    this.active = undefined;
  };
  disable() {
    this.field?.destroy();
    this.field = undefined;
    this.binding = undefined;
    this.abort();
  }

  inspect() {
    const field = this.field;
    return {
      mode: this.active?.mode ?? "off",
      valid: !!this.active,
      destroyed: this.destroyed,
      bytes: field?.bytes ?? 0,
      parameterBytes: this.destroyed ? 0 : parameterBytes,
      width: field?.field.width ?? 0,
      height: field?.field.height ?? 0,
      ...(this.active ?? {}),
      samples: this.active ? 2 * this.active.steps * this.active.slices : 0,
    };
  }

  texture() {
    if (!this.active || !this.field) throw Error("No submitted AO visibility");
    return this.field.field;
  }

  async readPixel(x: number, y: number) {
    return sample(this.device, this.memory, this.texture(), x, y);
  }

  render(
    encoder: GPUCommandEncoder,
    color: GPUTexture,
    frame: ScreenInputs,
    options: OcclusionOptions = {},
  ) {
    if (this.destroyed) throw Error("Ambient occlusion was destroyed");
    if (this.recorded.has(encoder)) throw Error("Use one AO view per submission");
    const config = settings(options);
    if (config.mode === "off" || config.intensity === 0) return this.disable();
    const sources = inputs(color, frame);
    const size = pack(this.data, frame, config);
    const old = this.field;
    const field =
      old && old.field.width === size.width && old.field.height === size.height
        ? old
        : allocate(this.device, this.memory, size);
    try {
      const binding =
        old === field && this.binding?.matches(sources)
          ? this.binding
          : bind(this.device, this.programs, this.params, field, sources);
      let view = this.targets.get(color);
      if (!view) {
        view = color.createView();
        this.targets.set(color, view);
      }
      this.device.queue.writeBuffer(this.params, 0, this.data);
      binding.record(encoder, view);
      if (old !== field) old?.destroy();
      this.field = field;
      this.binding = binding;
      this.active = config;
      this.recorded.add(encoder);
      onFrameAbort(encoder, this.abort);
    } catch (error) {
      if (old !== field) field.destroy();
      throw error;
    }
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.disable();
    this.params.destroy();
    this.reservation?.release(this.device.queue.onSubmittedWorkDone());
  }
}
