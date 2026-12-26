import type { Optional } from "@crystal/core";
import { type Memory, textureBytes } from "@crystal/resources";
import { Allocation } from "./allocation.ts";
import type { DrawBatch } from "./batch.ts";
import type { DepthMode } from "./depth.ts";
import { reduceSource, testBounds } from "./hiz.ts";
import { cullSource } from "./shaders.ts";

interface Mode {
  blockers: GPURenderPipeline;
  initial: GPUComputePipeline;
}

function reduction(
  device: GPUDevice,
  input: Parameters<typeof reduceSource>[0],
  inverted: boolean,
) {
  const label = `Farthest depth (${input})`;
  return device.createComputePipeline({
    label,
    layout: "auto",
    compute: { module: device.createShaderModule({ label, code: reduceSource(input, inverted) }) },
  });
}

function resources(
  device: GPUDevice,
  memory: Optional<Memory>,
  depth: GPUTexture,
  mode: Mode,
  reduce: GPUComputePipeline,
  cull: GPUComputePipeline,
) {
  const width = Math.ceil(depth.width / 2);
  const height = Math.ceil(depth.height / 2);
  const mipLevelCount = Math.floor(Math.log2(Math.max(width, height))) + 1;
  const format = "r32float";
  const vram = textureBytes({ width, height, mipLevelCount, format }) + 8;
  const allocation = new Allocation(device, memory, "Hierarchical depth", { vram });
  try {
    const pyramid = allocation.texture({
      label: "Farthest depth levels",
      size: [width, height],
      mipLevelCount,
      format,
      usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING,
    });
    const size = allocation.buffer({
      size: 8,
      usage: GPUBufferUsage.UNIFORM,
      mappedAtCreation: true,
    });
    new Uint32Array(size.getMappedRange()).set([depth.width, depth.height]);
    size.unmap();
    const group = device.createBindGroup({
      layout: cull.getBindGroupLayout(1),
      entries: [
        { binding: 0, resource: pyramid.createView() },
        { binding: 1, resource: { buffer: size } },
      ],
    });
    const view = depth.createView();
    let source = view;
    const levels = Array.from({ length: mipLevelCount }, (_, level) => {
      const destination = pyramid.createView({ baseMipLevel: level, mipLevelCount: 1 });
      const pipeline = level === 0 ? mode.initial : reduce;
      const group = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: source },
          { binding: 1, resource: destination },
        ],
      });
      source = destination;
      const groups = (n: number) => Math.ceil(Math.max(1, n >> level) / 8);
      return { pipeline, group, x: groups(width), y: groups(height) };
    });
    return { depth, view, mode, group, levels, allocation };
  } catch (error) {
    allocation.destroy();
    throw error;
  }
}

export class Occlusion {
  readonly cull: GPUComputePipeline;
  private readonly device: GPUDevice;
  private readonly memory: Optional<Memory>;
  private readonly mainDepth: DepthMode;
  private readonly vertex: GPUVertexState;
  private readonly layout: GPUPipelineLayout;
  private readonly reduce: GPUComputePipeline;
  private readonly modes = new Map<number, Mode>();
  private current: Optional<ReturnType<typeof resources>>;

  constructor(
    device: GPUDevice,
    memory: Optional<Memory>,
    compute: GPUBindGroupLayout,
    batch: GPUBindGroupLayout,
    vertex: GPUVertexState,
    mainDepth: DepthMode,
  ) {
    this.device = device;
    this.mainDepth = mainDepth;
    this.memory = memory;
    this.vertex = vertex;
    this.layout = device.createPipelineLayout({ bindGroupLayouts: [batch] });
    const hierarchy = device.createBindGroupLayout({
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.COMPUTE,
          texture: { sampleType: "unfilterable-float" },
        },
        { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: "uniform" } },
      ],
    });
    this.cull = device.createComputePipeline({
      label: "Hierarchical occlusion",
      layout: device.createPipelineLayout({ bindGroupLayouts: [compute, hierarchy] }),
      compute: {
        module: device.createShaderModule({
          label: "Occlusion test",
          code: cullSource(testBounds(mainDepth.inverted)),
        }),
      },
    });
    this.reduce = reduction(device, "level", mainDepth.inverted);
  }

  private mode(depth: GPUTexture) {
    const count = depth.sampleCount;
    let mode = this.modes.get(count);
    if (!mode) {
      const blockers = this.device.createRenderPipeline({
        label: "Occluder depth",
        layout: this.layout,
        vertex: this.vertex,
        multisample: { count },
        depthStencil: {
          format: depth.format,
          depthCompare: this.mainDepth.compare,
          depthWriteEnabled: true,
        },
      });
      mode = {
        blockers,
        initial: reduction(this.device, count === 1 ? "single" : "msaa", this.mainDepth.inverted),
      };
      this.modes.set(count, mode);
    }
    return mode;
  }

  prepare(depth: GPUTexture, active: boolean) {
    if (!active) {
      this.destroy();
      return;
    }
    if (this.current?.depth === depth) return;
    // Replacing the main depth attachment invalidates its old pyramid bindings.
    this.destroy();
    this.current = resources(
      this.device,
      this.memory,
      depth,
      this.mode(depth),
      this.reduce,
      this.cull,
    );
  }

  get levels() {
    return this.current?.levels.length ?? 0;
  }

  private ready() {
    if (!this.current) throw Error("Missing depth pyramid");
    return this.current;
  }

  draw(encoder: GPUCommandEncoder, batches: readonly DrawBatch[]) {
    const { view, mode } = this.ready();
    const pass = encoder.beginRenderPass({
      label: "Opaque blockers",
      colorAttachments: [],
      depthStencilAttachment: {
        view,
        depthLoadOp: "clear",
        depthClearValue: this.mainDepth.far,
        depthStoreOp: "store",
      },
    });
    pass.setPipeline(mode.blockers);
    for (const batch of batches) if (batch.occluder) batch.encode(pass);
    pass.end();
  }

  build(encoder: GPUCommandEncoder) {
    const pass = encoder.beginComputePass({ label: "Build depth pyramid" });
    for (const step of this.ready().levels) {
      pass.setPipeline(step.pipeline);
      pass.setBindGroup(0, step.group);
      pass.dispatchWorkgroups(step.x, step.y);
    }
    pass.end();
  }

  bind(pass: GPUComputePassEncoder) {
    pass.setPipeline(this.cull);
    pass.setBindGroup(1, this.ready().group);
  }

  destroy() {
    this.current?.allocation.destroy();
    this.current = undefined;
  }
}
