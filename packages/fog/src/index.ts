import type { Optional } from "@crystal/core";
import { onFrameAbort } from "@crystal/gpu";
import { timedPass } from "@crystal/graph";
import type { ScreenInputs } from "@crystal/renderer";
import type { Memory, Reservation } from "@crystal/resources";
import { type FogOptions, frameBytes, packFrame, validate } from "./settings.ts";
import { composite } from "./shaders.ts";

export type { FogOptions, HeightLayer } from "./settings.ts";

function pipeline(device: GPUDevice, samples: number) {
  const label = "Exponential height fog";
  const module = device.createShaderModule({ label, code: composite(samples) });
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
  private readonly sources = new WeakMap<GPUTexture, GPUBindGroup>();
  private readonly targets = new WeakMap<GPUTexture, GPUTextureView>();
  private destroyed = false;
  private mode: NonNullable<FogOptions["mode"]> = "off";

  inspect() {
    return { mode: this.mode, gridBytes: 0, parameters: this.destroyed ? 0 : frameBytes };
  }
  private readonly abort = () => {
    this.mode = "off";
  };

  constructor(device: GPUDevice, { memory }: { memory?: Memory } = {}) {
    this.device = device;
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

  private setup(depth: GPUTexture) {
    const count = depth.sampleCount;
    let program = this.programs.get(count);
    if (!program) {
      program = pipeline(this.device, count);
      this.programs.set(count, program);
    }
    let source = this.sources.get(depth);
    if (!source) {
      source = this.device.createBindGroup({
        layout: program.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: this.params } },
          { binding: 1, resource: depth.createView() },
        ],
      });
      this.sources.set(depth, source);
    }
    return { program, source };
  }

  render(
    encoder: GPUCommandEncoder,
    color: GPUTexture,
    inputs: ScreenInputs,
    options: FogOptions = {},
  ) {
    if (this.destroyed) throw Error("Fog was destroyed");
    if (options.mode === "off") {
      this.abort();
      return;
    }
    if (options.mode !== undefined && options.mode !== "height")
      throw RangeError("Unknown fog mode");
    validate(color, inputs);
    packFrame(this.frame, inputs, options);
    const { program, source } = this.setup(inputs.depth);
    let view = this.targets.get(color);
    if (!view) {
      view = color.createView();
      this.targets.set(color, view);
    }
    this.device.queue.writeBuffer(this.params, 0, this.frame);
    const pass = encoder.beginRenderPass(
      timedPass(encoder, {
        label: "Exponential height fog",
        colorAttachments: [{ view, loadOp: "load", storeOp: "store" }],
      }),
    );
    pass.setPipeline(program);
    pass.setBindGroup(0, source);
    pass.draw(3);
    pass.end();
    this.mode = "height";
    onFrameAbort(encoder, this.abort);
  }
  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.abort();
    this.programs.clear();
    this.params.destroy();
    this.ticket?.release(this.device.queue.onSubmittedWorkDone());
  }
}
