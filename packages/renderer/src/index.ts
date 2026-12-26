import type { Optional } from "@crystal/core";
import { compileGraph } from "@crystal/graph";
import { BudgetError, type Memory, textureBytes } from "@crystal/resources";
import { Allocation } from "./allocation.ts";
import { DrawBatch, drawStride, visibility } from "./batch.ts";
import { writeFrame } from "./frame.ts";
import { Geometry } from "./mesh.ts";
import { type Pipelines, pipelines } from "./pipeline.ts";
import { Targets } from "./targets.ts";
import type { Batch, Frame, Mesh, MeshData, RendererOptions, ShadowPass, Vec3 } from "./types.ts";

export type {
  Batch,
  Environment,
  Frame,
  Instance,
  Mesh,
  MeshData,
  RendererOptions,
  ShadowFrame,
  ShadowMap,
  ShadowPass,
  SurfaceKind,
  Vec3,
} from "./types.ts";

interface Context {
  encoder: GPUCommandEncoder;
  attachments: GPURenderPassDescriptor;
  msaa: boolean;
  batches: readonly DrawBatch[];
  materials: readonly Batch[];
  camera: Vec3;
  uniforms: Float32Array;
  programs: Pipelines;
}

function cull({ encoder, batches, programs }: Context) {
  for (const batch of batches) {
    encoder.clearBuffer(batch.draw, 4, 4);
    encoder.clearBuffer(batch.draw, drawStride + 4, 4);
  }
  const pass = encoder.beginComputePass({ label: "Cull instances" });
  pass.setPipeline(programs.cull);
  for (const batch of batches) {
    pass.setBindGroup(0, batch.compute);
    pass.dispatchWorkgroups(Math.ceil(batch.count / 64));
  }
  pass.end();
}

function shadows({ encoder, batches, programs, camera, uniforms, materials }: Context) {
  programs.shadow.record({
    light: uniforms.subarray(44, 60),
    camera,
    batches: materials,
    bounds(mesh) {
      if (!(mesh instanceof Geometry)) throw Error("Unknown shadow mesh");
      return mesh.bounds;
    },
    draw(view, project, offset) {
      const pass = encoder.beginRenderPass({
        label: "Sun depth",
        colorAttachments: [],
        depthStencilAttachment: {
          view,
          depthLoadOp: "clear",
          depthClearValue: 1,
          depthStoreOp: "store",
        },
      });
      pass.setPipeline(programs.caster);
      if (project) pass.setBindGroup(1, project, offset === undefined ? [] : [offset]);
      for (const batch of batches) batch.encode(pass, true);
      pass.end();
    },
  });
}

function forward({ encoder, batches, attachments, programs, msaa, materials }: Context) {
  const pass = encoder.beginRenderPass(attachments);
  const mode = programs.shaders(msaa);
  pass.setPipeline(mode.forward);
  pass.setBindGroup(1, programs.shadow.group);
  for (const batch of batches) {
    const { lightmap, albedoMap } = materials[batch.index];
    pass.setBindGroup(2, programs.maps.get(lightmap, albedoMap));
    batch.encode(pass);
  }
  pass.setPipeline(mode.background);
  pass.setBindGroup(0, mode.environment);
  pass.draw(3);
  pass.end();
}

function compile(shadow: boolean) {
  return compileGraph<Context>(
    [
      { name: "Cull", writes: ["visible"], run: cull },
      { name: "Shadow", reads: ["visible"], writes: ["sunDepth"], run: shadows },
      {
        name: "Forward",
        reads: shadow ? ["visible", "sunDepth"] : ["visible"],
        writes: ["color"],
        run: forward,
      },
    ],
    { outputs: ["color"] },
  );
}
const lit = compile(true);
const unshadowed = compile(false);

export class Renderer {
  private readonly programs: Pipelines;
  private readonly meshes = new Set<Geometry>();
  private readonly batches: DrawBatch[] = [];
  private readonly frame: GPUBuffer;
  private readonly device: GPUDevice;
  private readonly targets: Targets;
  private readonly uniforms: Float32Array<ArrayBuffer>;
  private readonly allocation: Allocation;
  private readonly memory: Optional<Memory>;
  private destroyed = false;
  private uploadedBytes = 0;
  private total = 0;

  constructor(device: GPUDevice, format: GPUTextureFormat, options: RendererOptions = {}) {
    const size = options.shadowSize ?? 2048;
    if (!Number.isInteger(size) || size < 1 || size > device.limits.maxTextureDimension2D)
      throw RangeError("Invalid shadow map size");
    this.device = device;
    this.memory = options.memory;
    const depth = options.shadow
      ? 0
      : textureBytes({ width: size, height: size, format: "depth32float" });
    const constantBytes = 64 * Float32Array.BYTES_PER_ELEMENT;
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
    try {
      custom = options.shadow?.create(device, this.memory);
      this.uniforms = new Float32Array(64);
      this.frame = this.allocation.buffer({
        size: this.uniforms.byteLength,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      });
      this.targets = new Targets(device, format, this.memory);
      this.programs = pipelines(
        this.allocation,
        device,
        format,
        this.frame,
        size,
        options.surfaceWGSL,
        options.skyWGSL,
        options.shadow?.wgsl,
        custom,
      );
    } catch (error) {
      custom?.destroy?.();
      this.allocation.destroy();
      throw error;
    }
  }
  private active() {
    if (this.destroyed) throw Error("The renderer has been destroyed");
  }
  createMesh(data: MeshData): Mesh {
    this.active();
    return new Geometry(this.device, data, this.meshes, this.memory);
  }

  private updateBatch(index: number, mesh: Geometry, batch: Batch) {
    const previous = this.batches[index];
    const count = batch.instances.length;
    const shrink = previous?.shrink(count);
    if (previous && previous.capacity >= count && !shrink)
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
      if (shrink && error instanceof BudgetError)
        return previous.update(this.device.queue, mesh, batch);
      throw error;
    }
  }

  private prepare({ batches }: Frame) {
    this.uploadedBytes = 0;
    let index = 0;
    this.total = batches.length;
    for (const [source, batch] of batches.entries()) {
      const { mesh, instances } = batch;
      if (!(mesh instanceof Geometry) || !mesh.usableOn(this.device))
        throw Error("Unknown or destroyed mesh");
      if (!instances.length) continue;
      this.uploadedBytes += this.updateBatch(index, mesh, batch);
      this.batches[index].index = source;
      index++;
    }
    while (this.batches.length > index) this.batches.pop()?.destroy();
  }
  render(encoder: GPUCommandEncoder, target: GPUTextureView, frame: Frame): void {
    this.active();
    for (const dimension of [frame.width, frame.height]) {
      if (
        !Number.isInteger(dimension) ||
        dimension < 1 ||
        dimension > this.device.limits.maxTextureDimension2D
      )
        throw RangeError("Invalid render target size");
    }
    writeFrame(this.uniforms, frame);
    this.prepare(frame);
    this.device.queue.writeBuffer(this.frame, 0, this.uniforms);
    const attachments = this.targets.attachment(target, frame);
    const plan = frame.shadows === false ? unshadowed : lit;
    plan.run({
      encoder,
      attachments,
      msaa: frame.msaa ?? true,
      batches: this.batches,
      materials: frame.batches,
      camera: frame.camera.position,
      uniforms: this.uniforms,
      programs: this.programs,
    });
    if (frame.shadows !== false) this.programs.shadow.capture?.(encoder);
  }
  async readStats() {
    this.active();
    const instances = this.batches.reduce((sum, batch) => sum + batch.count, 0);
    const batches = this.batches.length;
    const uploadedBytes = this.uploadedBytes;
    const visibleByBatch = await visibility(this.device, this.batches, this.total, this.memory);
    const visible = visibleByBatch.reduce((sum, n) => sum + n, 0);
    return { instances, batches, uploadedBytes, visibleByBatch, visible };
  }
  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const mesh of this.meshes) mesh.destroy();
    for (const batch of this.batches) batch.destroy();
    this.batches.length = 0;
    this.programs.shadow.destroy?.();
    this.allocation.destroy();
    this.targets.destroy();
  }
}
