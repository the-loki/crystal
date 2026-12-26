import type { Optional } from "@crystal/core";
import { onFrameAbort } from "@crystal/gpu";
import type { TemporalInputs } from "@crystal/renderer";
import type { Memory } from "@crystal/resources";
import type { SceneView, ViewContext } from "@crystal/view";
import { allocate, bindings, type Programs, programs, type Resources, validate } from "./gpu.ts";
import { sample } from "./readback.ts";
import { exposure, type MotionOptions, motionSettings } from "./settings.ts";

export { type MotionMode, type MotionOptions, motionSettings, motionSize } from "./settings.ts";

interface DepthInputs extends TemporalInputs {
  readonly invertedDepth?: boolean;
}
export interface MotionFrame {
  dt: number;
  reactive?: GPUTexture;
}
type State =
  | "initial"
  | "ready"
  | "reuse"
  | "off"
  | "reset"
  | "stationary"
  | "jump"
  | "changed"
  | "aborted"
  | "error"
  | "detached"
  | "destroyed";

export class MotionBlur {
  private readonly device: GPUDevice;
  private readonly memory: Optional<Memory>;
  private settings: Required<MotionOptions>;
  private resources: Optional<Resources>;
  private pipeline: Optional<Programs>;
  private groups: Optional<ReturnType<typeof bindings>>;
  private state: State = "initial";
  private frame = 0;
  private time: Optional<number>;
  private preExposure = 1;
  private detach: Optional<() => void>;
  constructor(device: GPUDevice, { memory, ...options }: MotionOptions & { memory?: Memory } = {}) {
    this.device = device;
    this.memory = memory;
    this.settings = motionSettings(options);
  }
  private active() {
    if (this.state === "destroyed") throw Error("Motion blur destroyed");
  }
  private get valid() {
    return this.state === "ready" || this.state === "reuse";
  }
  private get enabled() {
    return this.settings.mode !== "off" && this.settings.shutter > 0;
  }
  private clear(reason: State) {
    this.state = reason;
    this.time = undefined;
    this.groups = undefined;
    this.resources?.destroy();
    this.resources = undefined;
  }
  configure(options: MotionOptions = {}) {
    this.active();
    const next = motionSettings({ ...this.settings, ...options });
    if ((Object.keys(next) as (keyof MotionOptions)[]).every((k) => this.settings[k] === next[k]))
      return;
    this.settings = next;
    this.state = "changed";
    if (!this.enabled) this.clear("off");
  }
  private prepare({ width: w, height: h }: GPUTexture, { width: vw, height: vh }: GPUTexture) {
    const { mode } = this.settings;
    const old = this.resources;
    if (old && old.mode === mode && old.w === w && old.h === h && old.vw === vw && old.vh === vh)
      return old;
    const r = allocate(this.device, w, h, vw, vh, mode, this.memory);
    this.clear("error");
    this.resources = r;
    return r;
  }
  private readonly abort = () => {
    this.state = "aborted";
    this.frame--;
  };
  private readonly forget = () => {
    this.state = "aborted";
  };
  render(
    encoder: GPUCommandEncoder,
    hdr: GPUTexture,
    inputs: DepthInputs,
    { dt, reactive }: MotionFrame,
  ) {
    this.active();
    this.state = "error";
    this.time = undefined;
    if (!this.enabled) {
      this.state = "off";
      return;
    }
    if (inputs.reset) {
      this.state = "reset";
      return;
    }
    const factor = exposure(this.settings, dt);
    if (!factor) {
      this.state = dt ? "jump" : "stationary";
      return;
    }
    validate(hdr, inputs, reactive);
    const { device, settings } = this;
    const r = this.prepare(hdr, inputs.motion);
    if (!this.groups?.matches(hdr, inputs, reactive)) {
      this.pipeline ??= programs(device);
      this.groups = bindings(device, this.pipeline, r, hdr, inputs, reactive);
    }
    const { w, h, vw, vh, values } = r;
    values.set([
      w,
      h,
      vw,
      vh,
      vw / w,
      vh / h,
      w / vw,
      h / vh,
      ...inputs.jitter,
      factor,
      settings.maxRadius,
      settings.mode === "half" ? 2 : 1,
      (settings.samples - 1) / 2,
      Number(!!reactive),
      Number(!!inputs.invertedDepth),
    ]);
    device.queue.writeBuffer(r.params, 0, values);
    this.groups.record(encoder, false);
    this.state = "ready";
    this.frame++;
    onFrameAbort(encoder, this.abort);
  }
  private draw(view: SceneView, { encoder, display, output, dt, reset }: ViewContext) {
    const inputs: DepthInputs = view.renderer.temporalInputs();
    const {
      time,
      camera: { viewProjection: camera },
      reactive,
    } = output;
    const { resources: r, groups } = this;
    if (
      !dt &&
      !reset &&
      !inputs.reset &&
      this.valid &&
      r &&
      groups?.matches(display, inputs, reactive) &&
      time !== undefined &&
      this.time === time &&
      this.preExposure === inputs.preExposure &&
      r.values[15] === Number(!!inputs.invertedDepth) &&
      r.camera.every((v, i) => v === camera[i])
    ) {
      // A screenshot or a paused preview redraws the same instant with a new TAA jitter.
      r.values.set(inputs.jitter, 8);
      this.device.queue.writeBuffer(r.params, 0, r.values);
      groups.record(encoder, true);
      this.state = "reuse";
      onFrameAbort(encoder, this.forget);
      return;
    }
    this.render(encoder, display, inputs, { dt, ...(reactive && { reactive }) });
    if (this.valid) {
      this.time = time;
      this.preExposure = inputs.preExposure;
      this.resources?.camera.set(camera);
    }
  }
  attach(view: SceneView) {
    this.active();
    if (!view.temporal) throw Error("Motion blur requires a temporal view");
    if (this.detach) throw Error("Motion blur is already attached");
    const remove = view.graph.use("motion", (passes) => [
      ...passes.map((p) =>
        p.reads?.includes("resolved")
          ? { ...p, reads: p.reads.map((id) => (id === "resolved" ? "blurred" : id)) }
          : p,
      ),
      {
        name: "Motion blur",
        reads: ["resolved", "depth", "motion"],
        writes: ["blurred"],
        run: (ctx) => this.draw(view, ctx),
      },
    ]);
    const detach = () => {
      if (this.detach !== detach) return;
      remove();
      this.detach = undefined;
      this.clear("detached");
    };
    this.detach = detach;
    return detach;
  }
  inspect() {
    const r = this.resources;
    return {
      settings: { ...this.settings },
      frame: this.frame,
      halfShutter: this.valid ? (r?.values[10] ?? 0) : 0,
      invertedDepth: !!r?.values[15],
      state: this.state,
      valid: this.valid,
      reused: this.state === "reuse",
      destroyed: this.state === "destroyed",
      width: r?.w ?? 0,
      height: r?.h ?? 0,
      inputWidth: r?.vw ?? 0,
      inputHeight: r?.vh ?? 0,
      layerWidth: r?.dims.width ?? 0,
      layerHeight: r?.dims.height ?? 0,
      layerBytes: r?.dims.layerBytes ?? 0,
      tileBytes: r?.dims.tileBytes ?? 0,
      uniformBytes: r?.dims.uniformBytes ?? 0,
    };
  }
  async sample(x: number, y: number) {
    this.active();
    const r = this.resources;
    if (!this.valid || !r) throw Error("Render motion blur before sampling");
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= r.w || y >= r.h)
      throw RangeError("Motion sample outside the display");
    return sample(
      this.device,
      r,
      this.state === "ready" ? this.groups?.motion : undefined,
      x,
      y,
      this.memory,
    );
  }
  destroy() {
    if (this.state === "destroyed") return;
    this.detach?.();
    this.clear("destroyed");
    this.pipeline = undefined;
  }
}
