import type { Optional } from "@crystal/core";
import { onFrameAbort } from "@crystal/gpu";
import { timedPass } from "@crystal/graph";
import type { ScreenInputs } from "@crystal/renderer";
import type { Memory, Reservation } from "@crystal/resources";
import { allocate, type Grid, kernel, sample } from "./grid.ts";
import { lookup } from "./integrate.ts";
import { dimensions, packRegions, regionBytes } from "./regions.ts";
import { type FogOptions, frameBytes, packFrame, validate } from "./settings.ts";
import { composite } from "./shaders.ts";

export type { FogNoise, FogOptions, FogVolume, HeightLayer } from "./settings.ts";

function name(volume: boolean) {
  return volume ? "Fog composite" : "Exponential height fog";
}
function pipeline(device: GPUDevice, samples: number, volume: boolean) {
  const label = name(volume);
  const module = device.createShaderModule({
    label,
    code: composite(samples, volume ? lookup : undefined),
  });
  return device.createRenderPipeline({
    label,
    layout: "auto",
    vertex: { module },
    fragment: {
      module,
      targets: [
        {
          format: "rgba16float",
          blend: {
            color: { srcFactor: "one", dstFactor: "src-alpha" },
            alpha: { srcFactor: "zero", dstFactor: "one" },
          },
        },
      ],
    },
  });
}

export class Fog {
  private readonly device: GPUDevice;
  private readonly frame: Float32Array<ArrayBuffer>;
  private readonly params: GPUBuffer;
  private readonly ticket: Optional<Reservation>;
  private readonly programs = new Map<number, GPURenderPipeline>();
  private sources = new WeakMap<GPUTexture, GPUBindGroup>();
  private grid: Optional<Grid>;
  private integrate: Optional<ReturnType<typeof kernel>>;
  private readonly memory: Optional<Memory>;
  private readonly targets = new WeakMap<GPUTexture, GPUTextureView>();
  private destroyed = false;
  private activeVolumes = 0;
  private mode: NonNullable<FogOptions["mode"]> = "off";

  inspect() {
    const grid = this.grid;
    return {
      mode: this.mode,
      gridBytes: grid?.bytes ?? 0,
      parameters: this.destroyed ? 0 : frameBytes + (grid ? regionBytes : 0),
      ...(grid
        ? {
            width: grid.size.width,
            height: grid.size.height,
            slices: grid.size.depthOrArrayLayers - 1,
            volumes: this.activeVolumes,
          }
        : {}),
    };
  }
  async readCell(x: number, y: number, z: number) {
    if (this.mode !== "volume" || !this.grid) throw Error("No submitted fog field");
    return sample(this.device, this.memory, this.grid.field, x, y, z);
  }
  private readonly abort = () => {
    this.mode = "off";
  };

  constructor(device: GPUDevice, { memory }: { memory?: Memory } = {}) {
    this.device = device;
    this.memory = memory;
    this.ticket = memory?.reserve("Atmosphere parameters", { ram: frameBytes, vram: frameBytes });
    try {
      this.frame = new Float32Array(frameBytes / 4);
      this.params = device.createBuffer({
        label: "Atmosphere parameters",
        size: frameBytes,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      });
    } catch (error) {
      this.ticket?.release();
      throw error;
    }
  }

  private replace(grid?: Grid) {
    if (this.grid === grid) return;
    this.grid?.destroy();
    this.grid = grid;
    this.sources = new WeakMap();
    if (!grid) this.integrate = undefined;
  }

  private scatter(encoder: GPUCommandEncoder, inputs: ScreenInputs, options: FogOptions) {
    const size = dimensions(this.device, inputs, options);
    const previous = this.grid;
    const grid =
      previous &&
      previous.size.width === size.width &&
      previous.size.height === size.height &&
      previous.size.depthOrArrayLayers === size.depthOrArrayLayers
        ? previous
        : allocate(this.device, this.memory, size);
    try {
      const length = packRegions(this.frame, grid.data, options);
      const sources = {
        ...(inputs.sunFilter && options.shadows !== false && options.sun !== 0
          ? { sunFilter: inputs.sunFilter }
          : {}),
        ...(inputs.lights && options.lights !== 0 ? { lights: inputs.lights } : {}),
        ...(inputs.shadow && options.shadows !== false && options.sun !== 0
          ? { shadow: inputs.shadow }
          : {}),
      };
      if (!this.integrate?.matches(sources))
        this.integrate = kernel(this.device, this.params, sources);
      this.integrate.record(encoder, grid, length, sources);
      this.replace(grid);
    } catch (error) {
      if (previous !== grid) grid.destroy();
      throw error;
    }
  }

  private setup(depth: GPUTexture) {
    const key = this.grid ? -depth.sampleCount : depth.sampleCount;
    let program = this.programs.get(key);
    if (!program) {
      program = pipeline(this.device, depth.sampleCount, Boolean(this.grid));
      this.programs.set(key, program);
    }
    let source = this.sources.get(depth);
    if (!source) {
      source = this.device.createBindGroup({
        layout: program.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: this.params } },
          { binding: 1, resource: depth.createView() },
          ...(this.grid?.composite ?? []),
        ],
      });
      this.sources.set(depth, source);
    }
    return { program, source };
  }

  disable() {
    this.replace();
    this.abort();
  }

  render(
    encoder: GPUCommandEncoder,
    color: GPUTexture,
    inputs: ScreenInputs,
    options: FogOptions = {},
  ) {
    if (this.destroyed) throw Error("Fog was destroyed");
    if (options.mode === "off") return this.disable();
    if (options.mode !== undefined && options.mode !== "height" && options.mode !== "volume")
      throw RangeError("Unknown fog mode");
    validate(color, inputs);
    packFrame(this.frame, inputs, options);
    if (options.mode === "volume") this.scatter(encoder, inputs, options);
    else this.replace();
    const { program, source } = this.setup(inputs.depth);
    let view = this.targets.get(color);
    if (!view) {
      view = color.createView();
      this.targets.set(color, view);
    }
    this.device.queue.writeBuffer(this.params, 0, this.frame);
    const pass = encoder.beginRenderPass(
      timedPass(encoder, {
        label: name(Boolean(this.grid)),
        colorAttachments: [{ view, loadOp: "load", storeOp: "store" }],
      }),
    );
    pass.setPipeline(program);
    pass.setBindGroup(0, source);
    pass.draw(3);
    pass.end();
    this.mode = options.mode ?? "height";
    this.activeVolumes = this.frame[61];
    onFrameAbort(encoder, this.abort);
  }
  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.abort();
    this.replace();
    this.programs.clear();
    this.params.destroy();
    this.ticket?.release(this.device.queue.onSubmittedWorkDone());
  }
}
