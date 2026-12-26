import type { Optional } from "@crystal/core";
import { onFrameAbort } from "@crystal/gpu";
import type { TemporalInputs } from "@crystal/renderer";
import type { Memory, Reservation } from "@crystal/resources";
import { history, programs } from "./history.ts";
import { readPixel } from "./readback.ts";

type Reason = "initial" | "resize" | "renderer" | "manual" | "error" | "aborted";
const phases = [
  [4, 3],
  [2, 6],
  [6, 1],
  [1, 4],
  [5, 7],
  [3, 2],
  [7, 5],
  [0, 8],
];

function validate(color: GPUTexture, { depth, motion, jitter, preExposure }: TemporalInputs) {
  const { width, height } = color;
  if (
    color.format !== "rgba16float" ||
    !(color.usage & GPUTextureUsage.RENDER_ATTACHMENT) ||
    depth.format !== "depth32float" ||
    motion.format !== "rg16float"
  )
    throw RangeError("Expected an HDR scene, depth and motion textures");
  for (const texture of [color, depth, motion]) {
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

export class TemporalAA {
  private readonly device: GPUDevice;
  private readonly memory: Optional<Memory>;
  private readonly reservation: Optional<Reservation>;
  private readonly gpu: ReturnType<typeof programs>;
  private readonly ratio: Float32Array<ArrayBuffer>;
  private buffers: Optional<ReturnType<typeof history>>;
  private frames = 0;
  private phase = 0;
  private valid = false;
  private destroyed = false;
  private lastReset: Reason = "initial";
  private sinceReset = 0;
  private offset: TemporalInputs["jitter"] = [0, 0];
  private preExposure = 1;

  constructor(device: GPUDevice, options: { memory?: Memory } = {}) {
    this.device = device;
    this.memory = options.memory;
    this.reservation = this.memory?.reserve("TAA exposure", { ram: 4, vram: 4 });
    try {
      this.ratio = new Float32Array(1);
      this.gpu = programs(device);
    } catch (error) {
      this.reservation?.release();
      throw error;
    }
  }

  private active() {
    if (this.destroyed) throw Error("Temporal AA was destroyed");
  }

  jitter(): readonly [number, number] {
    this.active();
    const [x, y] = phases[this.phase];
    return [(x - 3.5) / 8, y / 9 - 0.5];
  }

  reset() {
    this.active();
    this.invalidate("manual");
    this.phase = 0;
  }

  private readonly abortFrame = () => {
    if (this.destroyed) return;
    this.frames--;
    this.phase = (this.phase + phases.length - 1) % phases.length;
    this.invalidate("aborted");
  };
  private invalidate(reason: Reason) {
    this.sinceReset = 0;
    this.valid = false;
    this.lastReset = reason;
  }

  private prepare(color: GPUTexture, inputs: TemporalInputs) {
    validate(color, inputs);
    const previous = this.buffers;
    if (!previous || previous.width !== color.width || previous.height !== color.height) {
      this.buffers = history(this.device, this.gpu, this.memory, color);
      previous?.destroy();
      if (previous) this.invalidate("resize");
      return this.buffers;
    }
    if (this.valid && inputs.reset) this.invalidate("renderer");
    return previous;
  }

  resolve(encoder: GPUCommandEncoder, color: GPUTexture, inputs: TemporalInputs) {
    this.active();
    try {
      const buffers = this.prepare(color, inputs);
      const ratio = Math.fround(inputs.preExposure / this.preExposure);
      this.ratio[0] = this.valid && Number.isFinite(ratio) ? ratio : 0;
      this.device.queue.writeBuffer(this.gpu.ratio, 0, this.ratio);
      buffers.record(encoder, color, inputs);
      this.offset = [...inputs.jitter];
      this.preExposure = inputs.preExposure;
      this.phase = (this.phase + 1) % phases.length;
      this.frames++;
      this.sinceReset++;
      this.valid = true;
      onFrameAbort(encoder, this.abortFrame);
    } catch (error) {
      this.invalidate("error");
      throw error;
    }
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
      jitter: [...this.offset],
      preExposure: this.preExposure,
      destroyed: this.destroyed,
    };
  }

  async readPixel(x: number, y: number) {
    this.active();
    if (!this.buffers || !this.valid) throw Error("No temporal history available");
    const frame = this.frames;
    const pixel = await readPixel(this.device, this.memory, this.buffers.latest(), x, y);
    return { frame, ...pixel };
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.valid = false;
    this.buffers?.destroy();
    this.buffers = undefined;
    this.gpu.ratio.destroy();
    this.reservation?.release(this.device.queue.onSubmittedWorkDone());
  }
}
