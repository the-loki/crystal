import type { Optional } from "@crystal/core";
import { onFrameAbort } from "@crystal/gpu";
import type { TemporalInputs } from "@crystal/renderer";
import type { Memory, Reservation } from "@crystal/resources";
import { history, programs } from "./history.ts";
import { readPixel } from "./readback.ts";

type Reason = "initial" | "depth" | "resize" | "renderer" | "manual" | "error" | "aborted";
function validate(
  color: GPUTexture,
  { depth, motion, jitter, preExposure }: TemporalInputs,
  target: GPUTexture,
  reactive?: GPUTexture,
) {
  const { width, height } = color;
  if (
    color.format !== "rgba16float" ||
    target.format !== "rgba16float" ||
    !(target.usage & GPUTextureUsage.RENDER_ATTACHMENT) ||
    target.dimension !== "2d" ||
    target.depthOrArrayLayers !== 1 ||
    target.sampleCount !== 1 ||
    target.mipLevelCount !== 1 ||
    (reactive && reactive.format !== "r8unorm") ||
    depth.format !== "depth32float" ||
    motion.format !== "rg16float"
  )
    throw RangeError("Expected an HDR scene, depth and motion textures");
  for (const texture of [color, depth, motion, reactive]) {
    if (!texture) continue;
    if (
      texture.width !== width ||
      texture.height !== height ||
      texture.dimension !== "2d" ||
      texture.depthOrArrayLayers !== 1 ||
      texture.sampleCount !== 1 ||
      texture.mipLevelCount !== 1 ||
      !(texture.usage & GPUTextureUsage.TEXTURE_BINDING)
    )
      throw RangeError("Expected matching single-sampled 2D texture inputs");
  }
  if (jitter.length !== 2 || !jitter.every((v) => Number.isFinite(v) && Math.abs(v) <= 0.5))
    throw RangeError("Expected jitter within half a pixel");
  if (!Number.isFinite(Math.fround(preExposure)) || Math.fround(preExposure) <= 0)
    throw RangeError("Expected a positive finite exposure");
}

export abstract class TemporalView {
  protected readonly device: GPUDevice;
  protected readonly memory: Optional<Memory>;
  private readonly reservation: Optional<Reservation>;
  private readonly gpu: ReturnType<typeof programs>;
  private readonly parameters: Float32Array<ArrayBuffer>;
  private buffers: Optional<ReturnType<typeof history>>;
  private frames = 0;
  protected phase = 0;
  private priorPhase = 0;
  private renderWidth = 0;
  private renderHeight = 0;
  private phaseCount = 0;
  private reactive = false;
  private invertedDepth = false;
  private inputChange: "steady" | "reset" | "reproject" = "steady";
  private valid = false;
  private destroyed = false;
  private lastReset: Reason = "initial";
  private sinceReset = 0;
  private offset: TemporalInputs["jitter"] = [0, 0];
  private preExposure = 1;

  protected constructor(
    device: GPUDevice,
    memory: Optional<Memory>,
    label: "TAA" | "TSR",
    shader: string,
  ) {
    this.device = device;
    this.memory = memory;
    const bytes = label === "TAA" ? 8 : 16;
    this.reservation = memory?.reserve(`${label} parameters`, {
      ram: bytes,
      vram: bytes,
    });
    try {
      this.parameters = new Float32Array(bytes / 4);
      this.gpu = programs(device, label, shader, bytes);
    } catch (error) {
      this.reservation?.release();
      throw error;
    }
  }

  protected active() {
    if (this.destroyed) throw Error("Temporal history was destroyed");
  }

  reset() {
    this.active();
    this.invalidate("manual");
    this.phase = 0;
  }

  private readonly abortFrame = () => {
    if (this.destroyed) return;
    this.frames--;
    this.phase = this.priorPhase;
    this.invalidate("aborted");
  };
  protected invalidate(reason: Reason) {
    this.sinceReset = 0;
    this.valid = false;
    this.lastReset = reason;
  }

  private prepare(target: GPUTexture, inputs: TemporalInputs) {
    const previous = this.buffers;
    if (!previous || previous.width !== target.width || previous.height !== target.height) {
      this.buffers = history(this.device, this.gpu, this.memory, target);
      previous?.destroy();
      if (previous) this.invalidate("resize");
      return this.buffers;
    }
    if (this.valid && inputs.reset) this.invalidate("renderer");
    return previous;
  }

  protected encode(
    encoder: GPUCommandEncoder,
    color: GPUTexture,
    inputs: TemporalInputs,
    target: GPUTexture,
    phaseCount: number,
    reactive?: GPUTexture,
  ) {
    this.active();
    try {
      validate(color, inputs, target, reactive);
      const changed =
        this.renderWidth !== 0 &&
        (this.renderWidth !== color.width || this.renderHeight !== color.height);
      const buffers = this.prepare(target, inputs);
      const reversed = inputs.invertedDepth ?? false;
      if (this.valid && reversed !== this.invertedDepth) this.invalidate("depth");
      const ratio = Math.fround(inputs.preExposure / this.preExposure);
      this.parameters[0] = this.valid && Number.isFinite(ratio) ? ratio : 0;
      this.parameters[1] = Number(reversed) | (reactive ? 2 : 0);
      if (this.parameters.length === 4) {
        this.parameters[2] = inputs.jitter[0];
        this.parameters[3] = inputs.jitter[1];
      }
      this.device.queue.writeBuffer(this.gpu.parameters, 0, this.parameters);
      buffers.record(encoder, color, inputs, target, reactive);
      this.inputChange = changed ? (this.parameters[0] > 0 ? "reproject" : "reset") : "steady";
      this.renderWidth = color.width;
      this.renderHeight = color.height;
      this.phaseCount = phaseCount;
      this.reactive = Boolean(reactive);
      this.invertedDepth = reversed;
      this.priorPhase = this.phase;
      this.offset = [...inputs.jitter];
      this.preExposure = inputs.preExposure;
      this.phase = (this.phase + 1) % phaseCount;
      this.frames++;
      this.sinceReset++;
      this.valid = true;
      onFrameAbort(encoder, this.abortFrame);
    } catch (error) {
      this.invalidate("error");
      throw error;
    }
  }

  protected scaleInfo() {
    return {
      renderWidth: this.renderWidth,
      renderHeight: this.renderHeight,
      phaseCount: this.phaseCount,
      reactive: this.reactive,
      inputChange: this.inputChange,
    };
  }

  inspect() {
    return {
      width: this.buffers?.width ?? 0,
      height: this.buffers?.height ?? 0,
      historyBytes: this.buffers?.bytes ?? 0,
      frames: this.frames,
      sinceReset: this.sinceReset,
      lastReset: this.lastReset,
      valid: this.valid,
      invertedDepth: this.invertedDepth,
      jitter: [...this.offset],
      preExposure: this.preExposure,
      destroyed: this.destroyed,
    };
  }

  async readPixel(x: number, y: number) {
    this.active();
    if (!this.buffers || !this.valid) throw Error("No temporal history available");
    const frame = this.frames;
    const pixel = await readPixel(
      this.device,
      this.memory,
      this.buffers.latest(),
      x,
      y,
      this.gpu.label,
    );
    return { frame, ...pixel };
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.valid = false;
    this.buffers?.destroy();
    this.buffers = undefined;
    this.gpu.parameters.destroy();
    this.reservation?.release(this.device.queue.onSubmittedWorkDone());
  }
}
