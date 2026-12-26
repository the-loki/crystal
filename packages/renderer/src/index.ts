import { compileGraph } from "@crystal/graph";
import { DrawBatch, drawStride, visibility } from "./batch.ts";
import { writeFrame } from "./frame.ts";
import { Geometry } from "./mesh.ts";
import { type Pipelines, pipelines } from "./pipeline.ts";
import { Targets } from "./targets.ts";
import type { Frame, Mesh, MeshData, RendererOptions } from "./types.ts";

export type {
  Batch,
  Environment,
  Frame,
  Instance,
  Mesh,
  MeshData,
  RendererOptions,
  SurfaceKind,
  Vec3,
} from "./types.ts";

interface Context {
  encoder: GPUCommandEncoder;
  attachments: GPURenderPassDescriptor;
  msaa: boolean;
  batches: readonly DrawBatch[];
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

function shadows({ encoder, batches, programs }: Context) {
  const { view, pipeline } = programs.shadow;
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
  pass.setPipeline(pipeline);
  for (const batch of batches) batch.encode(pass, true);
  pass.end();
}

function forward({ encoder, batches, attachments, programs, msaa }: Context) {
  const pass = encoder.beginRenderPass(attachments);
  const mode = programs.shaders(msaa);
  pass.setPipeline(mode.forward);
  pass.setBindGroup(1, programs.shadow.group);
  for (const batch of batches) {
    pass.setBindGroup(2, programs.maps.get(batch.lightmap, batch.albedoMap));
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
  private readonly uniforms = new Float32Array(64);
  private destroyed = false;
  private uploadedBytes = 0;
  private total = 0;

  constructor(device: GPUDevice, format: GPUTextureFormat, options: RendererOptions = {}) {
    const size = options.shadowSize ?? 2048;
    if (!Number.isInteger(size) || size < 1 || size > device.limits.maxTextureDimension2D)
      throw RangeError("Invalid shadow map size");
    this.device = device;
    this.frame = device.createBuffer({
      size: this.uniforms.byteLength,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    this.targets = new Targets(device, format);
    this.programs = pipelines(
      device,
      format,
      this.frame,
      size,
      options.surfaceWGSL,
      options.skyWGSL,
    );
  }
  private active() {
    if (this.destroyed) throw Error("The renderer has been destroyed");
  }
  createMesh(data: MeshData): Mesh {
    this.active();
    return new Geometry(this.device, data, this.meshes);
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
      let draw = this.batches[index];
      if (!draw || draw.capacity < instances.length) {
        const previous = draw;
        draw = new DrawBatch(this.device, this.programs, this.frame, mesh, instances.length);
        previous?.destroy();
        this.batches[index] = draw;
      }
      draw.index = source;
      this.uploadedBytes += draw.update(this.device.queue, mesh, batch);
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
      programs: this.programs,
    });
  }
  async readStats() {
    this.active();
    const instances = this.batches.reduce((sum, batch) => sum + batch.count, 0);
    const batches = this.batches.length;
    const uploadedBytes = this.uploadedBytes;
    const visibleByBatch = await visibility(this.device, this.batches, this.total);
    const visible = visibleByBatch.reduce((sum, n) => sum + n, 0);
    return { instances, batches, uploadedBytes, visibleByBatch, visible };
  }
  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const mesh of this.meshes) mesh.destroy();
    for (const batch of this.batches) batch.destroy();
    this.batches.length = 0;
    this.frame.destroy();
    this.programs.shadow.texture.destroy();
    this.programs.maps.destroy();
    this.targets.destroy();
  }
}
