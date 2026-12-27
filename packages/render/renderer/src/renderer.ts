import type { Optional } from "@crystal/core";
import { onFrameAbort } from "@crystal/gpu";
import { BudgetError, type Memory, textureBytes } from "@crystal/resources";
import { Allocation } from "./allocation.ts";
import { DrawBatch, visibility } from "./draw/batch.ts";
import { type Drawable, indirect } from "./draw/indirect.ts";
import { Geometry } from "./draw/mesh.ts";
import { readScreenInputs, writeFrame } from "./frame.ts";
import { createPlanSelector } from "./graph.ts";
import { MappedMaterial } from "./materials/material.ts";
import { project, Snapshot } from "./motion.ts";
import { drawForeground, type PassContext } from "./passes.ts";
import { type Pipelines, pipelines } from "./pipeline.ts";
import { Targets } from "./targets.ts";
import type {
  Batch,
  DynamicMesh,
  Frame,
  LightPass,
  Material,
  MaterialOptions,
  Mesh,
  MeshData,
  RendererOptions,
  ScreenInputs,
  ShadowPass,
  TemporalInputs,
} from "./types.ts";

export class Renderer {
  private readonly programs: Pipelines;
  private readonly shadowSize: number;
  private readonly selectPlan: ReturnType<typeof createPlanSelector>;
  private materials: Optional<Set<MappedMaterial>>;
  private readonly meshes = new Set<Geometry>();
  private readonly batches: DrawBatch[] = [];
  private readonly frame: GPUBuffer;
  private readonly device: GPUDevice;
  private readonly targets: Targets;
  private readonly uniforms: Float32Array<ArrayBuffer>;
  private readonly allocation: Allocation;
  private readonly memory: Optional<Memory>;
  private history: Optional<Snapshot>;
  private recorded = false;
  private serial = 0;
  private destroyed = false;
  private uploadedBytes = 0;
  private total = 0;

  constructor(device: GPUDevice, format: GPUTextureFormat, options: RendererOptions = {}) {
    const size = options.shadowSize ?? 2048;
    if (!Number.isInteger(size) || size < 1 || size > device.limits.maxTextureDimension2D)
      throw RangeError("Invalid shadow map size");
    if (options.surfaceData && format !== "rgba16float")
      throw RangeError("Surface data requires a linear RGBA16F render target");
    this.shadowSize = options.shadow ? 0 : size;
    this.device = device;
    this.memory = options.memory;
    const depth = options.shadow
      ? 0
      : textureBytes({ width: size, height: size, format: "depth32float" });
    const constantFloats = (options.motion ? 88 : 64) + 4;
    const constantBytes = constantFloats * Float32Array.BYTES_PER_ELEMENT;
    this.allocation = new Allocation(
      device,
      this.memory,
      "Renderer frame, shadow and material defaults",
      {
        ram: constantBytes,
        vram: constantBytes + depth + 8,
      },
    );
    let custom: Optional<ShadowPass>;
    let lights: Optional<LightPass>;
    try {
      custom = options.shadow?.create(device, this.memory);
      lights = options.lights?.create(device, this.memory);
      this.uniforms = new Float32Array(constantFloats);
      this.frame = this.allocation.buffer({
        size: this.uniforms.byteLength,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      });
      const output = custom?.receivers ? { ...options, sampleDepth: true } : options;
      this.targets = new Targets(device, format, output);
      this.programs = pipelines(
        this.allocation,
        device,
        format,
        this.frame,
        size,
        options,
        custom,
        lights,
      );
      this.selectPlan = createPlanSelector(output, this.programs);
    } catch (error) {
      lights?.destroy();
      custom?.destroy?.();
      this.allocation.destroy();
      throw error;
    }
  }

  private active() {
    if (this.destroyed) throw Error("The renderer has been destroyed");
  }

  createMaterial(options: MaterialOptions = {}): Material {
    this.active();
    this.materials ??= new Set();
    return new MappedMaterial(this.device, options, this.materials, this.memory);
  }

  createMesh(data: MeshData): Mesh {
    this.active();
    return new Geometry(this.device, data, this.meshes, this.memory);
  }

  createDynamicMesh(data: MeshData, mode: "upload" | "storage" = "upload"): DynamicMesh {
    this.active();
    return new Geometry(this.device, data, this.meshes, this.memory, mode);
  }

  private updateBatch(index: number, mesh: Drawable, batch: Batch) {
    const previous = this.batches[index];
    const count = batch.instances.length;
    const shrink = previous?.shrink(count);
    const compatible =
      previous && (previous.mesh === mesh || (!previous.stream && !indirect(mesh)));
    if (compatible && previous.capacity >= count && !shrink)
      return previous.update(this.device.queue, mesh, batch);
    let next: Optional<DrawBatch>;
    try {
      next = new DrawBatch(this.device, this.programs, this.frame, mesh, count, this.memory);
      const bytes = next.update(this.device.queue, mesh, batch);
      this.batches[index] = next;
      previous?.destroy();
      return bytes;
    } catch (error) {
      next?.destroy();
      if (compatible && shrink && error instanceof BudgetError)
        return previous.update(this.device.queue, mesh, batch);
      throw error;
    }
  }

  private prepare({ batches, shadows }: Frame) {
    this.uploadedBytes = 0;
    let index = 0;
    this.total = batches.length;
    for (const [source, batch] of batches.entries()) {
      if (
        batch.shadowOnly &&
        (shadows === false || batch.castShadow === false || batch.transparent)
      )
        continue;
      const { mesh, instances } = batch;
      if ((!(mesh instanceof Geometry) && !indirect(mesh)) || !mesh.usableOn(this.device))
        throw Error("Unknown or destroyed mesh");
      if (batch.pbr && (!(batch.pbr instanceof MappedMaterial) || !batch.pbr.usableOn(this.device)))
        throw Error("Unknown or destroyed material");
      if (!instances.length) continue;
      this.uploadedBytes += this.updateBatch(index, mesh, batch);
      this.batches[index].index = source;
      this.batches[index].occluder =
        batch.occluder === true &&
        !batch.shadowOnly &&
        !indirect(mesh) &&
        !batch.transparent &&
        batch.surface !== "custom" &&
        !batch.pbr?.masked;
      index++;
    }
    while (this.batches.length > index) this.batches.pop()?.destroy();
  }

  render(encoder: GPUCommandEncoder, target: GPUTextureView, frame: Frame): void {
    this.record(encoder, target, frame, false);
  }

  /** Record the scene now and draw foreground effects once, before resolving the same encoder. */
  renderLayers(
    encoder: GPUCommandEncoder,
    target: GPUTextureView,
    frame: Frame,
  ): Optional<() => void> {
    if (!this.targets.retained || frame.msaa !== false)
      throw Error("Foreground requires retained single-sample depth");
    const context = this.record(encoder, target, frame, true);
    if (!context.foreground) return;
    const serial = this.serial;
    return () => {
      this.active();
      if (this.serial !== serial || !this.recorded || !context.foreground)
        throw Error("Expired foreground layer");
      context.foreground = false;
      drawForeground(context);
    };
  }

  private record(
    encoder: GPUCommandEncoder,
    target: GPUTextureView,
    frame: Frame,
    separate: boolean,
  ) {
    this.active();
    this.serial++;
    this.recorded = false;
    for (const dimension of [frame.width, frame.height]) {
      if (
        !Number.isInteger(dimension) ||
        dimension < 1 ||
        dimension > this.device.limits.maxTextureDimension2D
      )
        throw RangeError("Invalid render target size");
    }
    this.programs.maps.prepare();
    writeFrame(this.uniforms, frame, this.shadowSize, this.programs.shadow);
    if (!this.programs.motion && (frame.jitter || frame.resetHistory))
      throw Error("Enable motion vectors for temporal controls");
    if (this.targets.extra && frame.msaa) throw RangeError("Surface data requires single sampling");
    const projected = this.programs.motion
      ? project(frame, this.uniforms)
      : this.targets.extra
        ? { ...frame, msaa: false }
        : frame;
    this.prepare(frame);
    const context: PassContext = {
      separate,
      foreground: separate && !!projected.overlay,
      frame: projected,
      encoder,
      attachments: this.targets.attachment(target, projected),
      batches: this.batches,
      uniforms: this.uniforms,
      programs: this.programs,
      targets: this.targets,
    };
    const plan = this.selectPlan(context);
    const next = this.programs.motion
      ? Snapshot.next(this.batches, this.history, this.memory)
      : undefined;
    try {
      if (next)
        this.uploadedBytes += next.capture(
          this.device.queue,
          this.uniforms,
          frame,
          this.batches,
          this.history,
        );
      this.device.queue.writeBuffer(this.frame, 0, this.uniforms);
      if (this.targets.retained || this.programs.shadow.abort)
        onFrameAbort(encoder, this.abortFrame);
      plan.run(context);
      if (projected.shadows !== false) this.programs.shadow.capture?.(encoder);
      next?.commit(frame);
      if (next !== this.history) this.history?.destroy();
      this.history = next;
      this.recorded = true;
      return context;
    } catch (error) {
      if (next !== this.history) next?.destroy();
      throw error;
    }
  }

  private readonly abortFrame = () => {
    if (this.destroyed) return;
    this.recorded = false;
    this.history?.destroy();
    this.history = undefined;
    this.programs.shadow.abort?.();
  };

  screenInputs(): ScreenInputs {
    this.active();
    if (!this.recorded || !this.targets.retained)
      throw Error("Record a frame with sampleDepth, surfaceData or motion enabled");
    return readScreenInputs(this.uniforms, this.targets, this.programs);
  }

  temporalInputs(): TemporalInputs {
    this.active();
    if (!this.recorded || !this.history) throw Error("No temporal frame has been recorded");
    const { jitter, preExposure, reset } = this.history;
    return {
      ...this.targets.inputs(),
      jitter,
      preExposure,
      reset,
    };
  }

  async readStats() {
    this.active();
    const instances = this.batches.reduce((sum, batch) => sum + batch.count, 0);
    const batches = this.batches.length;
    const uploadedBytes = this.uploadedBytes;
    const occlusionLevels = this.programs.occlusion?.levels ?? 0;
    const { visibleByBatch, occludedByBatch } = await visibility(
      this.device,
      this.batches,
      this.total,
      occlusionLevels > 0,
      this.memory,
    );
    const occluded = occludedByBatch.reduce((sum, n) => sum + n, 0);
    const visible = visibleByBatch.reduce((sum, n) => sum + n, 0);
    return {
      instances,
      batches,
      uploadedBytes,
      visibleByBatch,
      visible,
      occludedByBatch,
      occluded,
      occlusionLevels,
    };
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.materials) for (const material of this.materials) material.destroy();
    for (const mesh of this.meshes) mesh.destroy();
    for (const batch of this.batches) batch.destroy();
    this.batches.length = 0;
    this.programs.occlusion?.destroy();
    this.programs.lights?.destroy();
    this.programs.shadow.destroy?.();
    this.allocation.destroy();
    this.targets.destroy();
    this.history?.destroy();
    this.history = undefined;
  }
}
