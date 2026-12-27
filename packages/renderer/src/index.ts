import type { Optional } from "@crystal/core";
import { onFrameAbort } from "@crystal/gpu";
import { compileGraph, type Pass, timedPass } from "@crystal/graph";
import { BudgetError, type Memory, textureBytes } from "@crystal/resources";
import { Allocation } from "./allocation.ts";
import { DrawBatch, drawStride, visibility } from "./batch.ts";
import { writeFrame } from "./frame.ts";
import { type Drawable, indirect } from "./indirect.ts";
import { MappedMaterial } from "./material.ts";
import { Geometry } from "./mesh.ts";
import { project, Snapshot } from "./motion.ts";
import type { Occlusion } from "./occlusion.ts";
import { stripSize } from "./ordered.ts";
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

export type {
  IndirectBindings,
  IndirectDraw,
  IndirectMesh,
  IndirectOcclusion,
} from "./indirect.ts";
export { type IndexedGeometry, indexedGeometry } from "./mesh.ts";
export { worldNoiseWGSL } from "./noise.ts";
export type { Variant as SurfaceVariant } from "./pbr.ts";
export { shared as instanceWGSL } from "./shaders.ts";
export type {
  Batch,
  DynamicMesh,
  Environment,
  Frame,
  IndirectLight,
  Instance,
  Irradiance,
  LightFrame,
  LightPass,
  LocalLights,
  Material,
  MaterialBinding,
  MaterialOptions,
  Mesh,
  MeshData,
  RendererOptions,
  ScreenBinding,
  ScreenInputs,
  ShadowFrame,
  ShadowMap,
  ShadowPass,
  ShadowReceivers,
  Sky,
  SunFilter,
  SurfaceKind,
  SurfaceProgram,
  TemporalInputs,
  Vec3,
} from "./types.ts";

interface Context {
  separate: boolean;
  foreground: boolean;
  frame: Frame;
  encoder: GPUCommandEncoder;
  attachments: GPURenderPassDescriptor;
  batches: readonly DrawBatch[];
  uniforms: Float32Array;
  programs: Pipelines;
  targets: Targets;
}

function cull(
  { encoder, batches, programs }: Context,
  phase: "all" | "blockers" | "test",
  occlusion?: Occlusion,
) {
  if (phase !== "test")
    for (const batch of batches) {
      encoder.clearBuffer(batch.draw, 4, 4);
      encoder.clearBuffer(batch.draw, drawStride + 4, 4);
      if (phase === "blockers") encoder.clearBuffer(batch.draw, drawStride * 2, 4);
    }
  const pass = encoder.beginComputePass({ label: `Cull ${phase}` });
  if (occlusion) occlusion.bind(pass);
  else pass.setPipeline(programs.cull);
  for (const batch of batches) {
    if (phase !== "all" && batch.occluder !== (phase === "blockers")) continue;
    pass.setBindGroup(0, batch.compute);
    pass.dispatchWorkgroups(batch.cullGroups);
  }
  if (phase !== "blockers") {
    let expanding = false;
    for (const batch of batches) {
      if (!batch.needsExpansion) continue;
      if (!expanding) pass.setPipeline(programs.expand());
      expanding = true;
      pass.setBindGroup(0, batch.compute);
      pass.dispatchWorkgroups(Math.ceil(batch.count / stripSize));
    }
  }
  pass.end();
}

function culling(occlusion?: Occlusion): Pass<Context>[] {
  if (!occlusion) return [{ name: "Cull", writes: ["visible"], run: (ctx) => cull(ctx, "all") }];
  return [
    { name: "Cull blockers", writes: ["blockers"], run: (ctx) => cull(ctx, "blockers") },
    {
      name: "Occluder depth",
      reads: ["blockers"],
      writes: ["opaqueDepth"],
      run: (ctx) => occlusion.draw(ctx.encoder, ctx.batches),
    },
    {
      name: "Depth pyramid",
      reads: ["opaqueDepth"],
      writes: ["farthestDepth"],
      run: (ctx) => occlusion.build(ctx.encoder),
    },
    {
      name: "Cull candidates",
      reads: ["farthestDepth", "blockers"],
      writes: ["visible"],
      run: (ctx) => cull(ctx, "test", occlusion),
    },
  ];
}

function shadows({ encoder, batches, programs, frame, uniforms }: Context) {
  const casters = frame.batches.filter((batch) => batch.castShadow !== false && !batch.transparent);
  programs.shadow.record({
    light: uniforms.subarray(44, 60),
    camera: frame.camera.position,
    batches: casters,
    bounds(mesh) {
      if (!(mesh instanceof Geometry) && !indirect(mesh)) throw Error("Unknown shadow mesh");
      return mesh.bounds;
    },
    draw(view, project, offset, include) {
      const pass = encoder.beginRenderPass({
        label: "Sun depth",
        colorAttachments: [],
        depthStencilAttachment: {
          view,
          depthLoadOp: "clear",
          depthClearValue: 0,
          depthStoreOp: "store",
        },
      });
      try {
        let previous: Optional<GPURenderPipeline>;
        if (project) pass.setBindGroup(1, project, offset === undefined ? [] : [offset]);
        for (const batch of batches) {
          const source = frame.batches[batch.index];
          if (source.castShadow === false || source.transparent || (include && !include(source)))
            continue;
          const { pbr, lightmap, albedoMap } = source;
          const pipeline = batch.surfaces
            .variant(Boolean(pbr?.masked), Boolean(batch.mesh.extra))
            .caster();
          if (previous !== pipeline) pass.setPipeline(pipeline);
          previous = pipeline;
          if (pbr?.masked) pass.setBindGroup(2, programs.maps.get(lightmap, albedoMap, pbr));
          batch.encode(pass, true);
        }
      } finally {
        pass.end();
      }
    },
  });
}

function forwardMeshes(
  context: Context,
  pass: GPURenderPassEncoder,
  count: number,
  layer: boolean | "foreground",
) {
  const { batches, programs, frame, separate } = context;
  let previous: Optional<GPURenderPipeline>;
  pass.setBindGroup(1, programs.shadow.group);
  for (const batch of batches) {
    const source = frame.batches[batch.index];
    if (source.shadowOnly) continue;
    const target =
      separate && source.transparent === "foreground" ? "foreground" : Boolean(source.transparent);
    if (target !== layer) {
      if (target === "foreground") context.foreground = true;
      continue;
    }
    const { lightmap, albedoMap, materialGroup, pbr } = source;
    const program =
      pbr instanceof MappedMaterial && source.surface === "custom"
        ? pbr.bindings.surfaceWGSL
        : undefined;
    const variant = batch.surfaces.variant(!!pbr, Boolean(batch.mesh.extra), program);
    const pipeline = variant.forward(count, Boolean(layer));
    if (previous !== pipeline) pass.setPipeline(pipeline);
    previous = pipeline;
    if (programs.material) pass.setBindGroup(3, materialGroup ?? programs.material.group);
    pass.setBindGroup(2, programs.maps.get(lightmap, albedoMap, pbr));
    batch.encode(pass);
  }
}
function forward(context: Context) {
  const { encoder, attachments, programs, frame } = context;
  const pass = encoder.beginRenderPass(timedPass(encoder, attachments));
  try {
    const mode = programs.shaders(frame.msaa);
    forwardMeshes(context, pass, mode.count, false);
    pass.setPipeline(mode.background);
    pass.setBindGroup(0, mode.environment);
    pass.draw(3);
    forwardMeshes(context, pass, mode.count, true);
    if (!context.foreground) frame.overlay?.(pass, frame);
  } finally {
    pass.end();
  }
}

function drawForeground(context: Context) {
  const { encoder, attachments, frame } = context;
  const colors = Array.from(attachments.colorAttachments, (attachment) =>
    attachment ? { ...attachment, loadOp: "load" as const } : null,
  );
  const depth = attachments.depthStencilAttachment;
  if (!depth) throw Error("Missing foreground depth");
  const pass = encoder.beginRenderPass(
    timedPass(encoder, {
      label: "Foreground",
      colorAttachments: colors,
      depthStencilAttachment: { ...depth, depthLoadOp: "load" },
    }),
  );
  try {
    forwardMeshes(context, pass, 1, "foreground");
    frame.overlay?.(pass, frame);
  } finally {
    pass.end();
  }
}

function lightTiles({ encoder, frame, programs }: Context) {
  const { lights, maps } = programs;
  if (lights) maps.update(lights.record(encoder, frame));
}

function compile(
  shadow: boolean,
  local: boolean,
  outputs: readonly string[],
  receive?: ShadowPass["receivers"],
  occlusion?: Occlusion,
) {
  const reads = ["draws"];
  // Reserve the light lists before committing shadow cache changes.
  if (local) reads.push("tiles");
  if (shadow) reads.push("sunDepth");
  const feedback: Pass<Context>[] = receive
    ? [
        {
          name: "Shadow receivers",
          reads: ["depth"],
          writes: ["shadowDemand"],
          run: ({ encoder, targets, frame, uniforms }) =>
            receive(encoder, {
              depth: targets.depth(),
              camera: frame.camera,
              light: uniforms.subarray(44, 60),
            }),
        },
      ]
    : [];
  return compileGraph<Context>(
    [
      ...culling(occlusion),
      {
        name: "Prepare draws",
        reads: occlusion ? ["visible", "farthestDepth"] : ["visible"],
        writes: ["draws"],
        run({ encoder, frame, batches }: Context) {
          for (const batch of batches)
            batch.stream?.record(encoder, frame, batch.index, occlusion?.indirect);
        },
      },
      ...(local ? [{ name: "Light tiles", writes: ["tiles"], run: lightTiles }] : []),
      { name: "Shadow", reads: ["draws"], writes: ["sunDepth"], run: shadows },
      {
        name: "Forward",
        reads,
        writes: outputs,
        run: forward,
      },
      ...feedback,
    ],
    { outputs: receive ? [...outputs, "shadowDemand"] : outputs },
  );
}

function plans(options: RendererOptions, shadow: ShadowPass, occlusion?: Occlusion) {
  const outputs = ["color"];
  if (options.sampleDepth || options.motion || options.surfaceData) outputs.push("depth");
  if (options.surfaceData) outputs.push("indirect", "normalRoughness");
  if (options.motion) outputs.push("motion");
  const local = Boolean(options.lights);
  return {
    lit: compile(true, local, outputs, shadow.receivers?.bind(shadow), occlusion),
    unshadowed: compile(false, local, outputs, undefined, occlusion),
  };
}

export class Renderer {
  private readonly programs: Pipelines;
  private readonly shadowSize: number;
  private readonly plans: ReturnType<typeof plans>;
  private readonly occluded: Optional<ReturnType<typeof plans>>;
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
      this.plans = plans(output, this.programs.shadow);
      if (this.programs.occlusion)
        this.occluded = plans(output, this.programs.shadow, this.programs.occlusion);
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
    const attachments = this.targets.attachment(target, projected);
    const selected = this.selectPlans(projected);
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
      const context = this.encode(encoder, attachments, projected, selected, separate);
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
  private selectPlans(frame: Frame) {
    const occlusion = this.programs.occlusion;
    if (!occlusion || !this.occluded) return this.plans;
    const active =
      frame.occlusion !== false &&
      !frame.clipPlane &&
      this.batches.some((b) => b.occluder) &&
      this.batches.some((b) => !b.occluder);
    occlusion.prepare(this.targets.depth(), active);
    return active ? this.occluded : this.plans;
  }
  private encode(
    encoder: GPUCommandEncoder,
    attachments: GPURenderPassDescriptor,
    frame: Frame,
    selected: ReturnType<typeof plans>,
    separate: boolean,
  ) {
    const plan = frame.shadows === false ? selected.unshadowed : selected.lit;
    const context: Context = {
      separate,
      foreground: separate && !!frame.overlay,
      frame,
      encoder,
      attachments,
      batches: this.batches,
      uniforms: this.uniforms,
      programs: this.programs,
      targets: this.targets,
    };
    plan.run(context);
    if (frame.shadows !== false) this.programs.shadow.capture?.(encoder);
    return context;
  }
  screenInputs(): ScreenInputs {
    this.active();
    if (!this.recorded || !this.targets.retained)
      throw Error("Record a frame with sampleDepth, surfaceData or motion enabled");
    const u = this.uniforms;
    const { lights, shadow } = this.programs;
    return {
      depth: this.targets.depth(),
      ...this.targets.surfaces(),
      camera: {
        viewProjection: u.subarray(0, 16),
        position: [u[16], u[17], u[18]],
      },
      sunDirection: [u[20], u[21], u[22]],
      sunColor: [u[24], u[25], u[26]],
      preExposure: u[27],
      shadowBias: u[31],
      lightProjection: u.subarray(44, 60),
      ...(this.programs.sunFilter?.screen && { sunFilter: this.programs.sunFilter.screen }),
      ...(u[23] && shadow.screen ? { shadow: shadow.screen } : {}),
      ...(lights?.screen ? { lights: lights.screen() } : {}),
    };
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
