import type { Optional } from "@crystal/core";
import { invert } from "@crystal/geometry";
import { onFrameAbort } from "@crystal/gpu";
import type { ScreenInputs } from "@crystal/renderer";
import type { Memory } from "@crystal/resources";
import type { SceneView } from "@crystal/view";
import { bindings, byteSize, type Programs, programs, textures } from "./gpu.ts";
import { sample } from "./readback.ts";
import {
  type ReflectionMode,
  type ReflectionOptions,
  reflectionSettings,
  reflectionSize,
} from "./settings.ts";

export {
  type ReflectionMode,
  type ReflectionOptions,
  reflectionSettings,
  reflectionSize,
} from "./settings.ts";

function allocate(device: GPUDevice, w: number, h: number, mode: ReflectionMode, memory?: Memory) {
  const dims = reflectionSize(w, h, mode);
  const ticket = memory?.reserve("Screen reflections", {
    vram: dims.hitBytes + dims.pyramidBytes + byteSize,
    ram: byteSize,
  });
  try {
    const { hits, pyramid } = textures(device, dims);
    const destroy = () => {
      hits.destroy();
      pyramid.destroy();
      ticket?.release(device.queue.onSubmittedWorkDone());
    };
    try {
      const params = device.createBuffer({
        label: "Reflection parameters",
        size: byteSize,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      });
      const values = new Float32Array(byteSize / 4);
      return {
        w,
        h,
        mode,
        dims,
        hits,
        pyramid,
        params,
        values,
        destroy() {
          params.destroy();
          destroy();
        },
      };
    } catch (error) {
      hits.destroy();
      pyramid.destroy();
      throw error;
    }
  } catch (error) {
    ticket?.release();
    throw error;
  }
}

export class Reflections {
  private readonly device: GPUDevice;
  private readonly memory: Optional<Memory>;
  private settings: Required<ReflectionOptions>;
  private resources: Optional<ReturnType<typeof allocate>>;
  private pipelines: Optional<Programs>;
  private groups: Optional<ReturnType<typeof bindings>>;
  private valid = false;
  private destroyed = false;
  private frame = 0;
  constructor(
    device: GPUDevice,
    { memory, ...options }: ReflectionOptions & { memory?: Memory } = {},
  ) {
    this.device = device;
    this.memory = memory;
    this.settings = reflectionSettings(options);
  }
  private active() {
    if (this.destroyed) throw Error("Reflections destroyed");
  }
  configure(settings: ReflectionOptions = {}) {
    this.active();
    this.settings = reflectionSettings(settings);
    this.valid = false;
    if (this.settings.mode === "off" || !this.settings.strength) this.clear();
  }
  private clear() {
    this.valid = false;
    this.groups = undefined;
    this.resources?.destroy();
    this.resources = undefined;
  }
  private prepare(w: number, h: number, mode: ReflectionMode) {
    const old = this.resources;
    if (old && old.w === w && old.h === h && old.mode === mode) return old;
    const next = allocate(this.device, w, h, mode, this.memory);
    this.clear();
    this.resources = next;
    return next;
  }
  private readonly abort = () => {
    this.valid = false;
    this.frame--;
  };
  render(encoder: GPUCommandEncoder, hdr: GPUTexture, inputs: ScreenInputs) {
    this.active();
    const { mode, distance, thickness, strength, maxRoughness, edge, steps } = this.settings;
    if (mode === "off" || !strength) return;
    this.valid = false;
    const { width, height } = hdr;
    if (
      hdr.format !== "rgba16float" ||
      !inputs.indirect ||
      !inputs.normalRoughness ||
      !(hdr.usage & GPUTextureUsage.RENDER_ATTACHMENT) ||
      [hdr, inputs.indirect, inputs.normalRoughness, inputs.depth].some(
        (t) =>
          t.width !== width ||
          t.height !== height ||
          t.sampleCount !== 1 ||
          !(t.usage & GPUTextureUsage.TEXTURE_BINDING),
      )
    )
      throw RangeError("Reflections require HDR, depth and surface data of equal dimensions");
    const vp = inputs.camera.viewProjection;
    const inverse = invert(vp);
    const { device } = this;
    const { values, params, hits, pyramid } = this.prepare(width, height, mode);
    if (!this.groups?.matches(inputs, hdr)) {
      this.pipelines ??= programs(device);
      this.groups = bindings(device, this.pipelines, params, inputs, hdr, hits, pyramid);
    }
    values.set(vp);
    values.set(inverse, 16);
    values.set(inputs.camera.position, 32);
    values.set(
      [mode === "half" ? 2 : 1, distance, thickness, strength, maxRoughness, steps, edge],
      35,
    );
    values[42] = inputs.camera.invertedDepth ? -1 : 1;
    values[43] = inputs.camera.invertedDepth ? 0 : 1;
    device.queue.writeBuffer(params, 0, values);
    this.groups.record(encoder);
    this.valid = true;
    this.frame++;
    onFrameAbort(encoder, this.abort);
  }
  attach(view: SceneView) {
    this.active();
    if (!view.surfaceData) throw Error("Enable surfaceData before attaching screen reflections");
    return view.graph.use("reflections", (passes) => {
      const input = passes.some((pass) => pass.writes?.includes("occluded")) ? "occluded" : "hdr";
      return [
        ...passes.map((pass) =>
          pass.reads?.includes(input)
            ? { ...pass, reads: pass.reads.map((name) => (name === input ? "reflected" : name)) }
            : pass,
        ),
        {
          name: "Screen reflections",
          reads: [input, "depth", "normalRoughness", "indirect"],
          writes: ["reflected"],
          run: ({ encoder, hdr }) => this.render(encoder, hdr, view.renderer.screenInputs()),
        },
      ];
    });
  }

  inspect() {
    const r = this.resources;
    return {
      settings: { ...this.settings },
      valid: this.valid,
      frame: this.frame,
      destroyed: this.destroyed,
      width: r?.w ?? 0,
      height: r?.h ?? 0,
      rayWidth: r?.dims.width ?? 0,
      rayHeight: r?.dims.height ?? 0,
      levels: r?.dims.levels ?? 0,
      hitBytes: r?.dims.hitBytes ?? 0,
      pyramidBytes: r?.dims.pyramidBytes ?? 0,
      uniformBytes: r ? byteSize : 0,
    };
  }
  async sample(x: number, y: number) {
    this.active();
    const r = this.resources;
    if (!this.valid || !r) throw Error("Render reflections before sampling");
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= r.w || y >= r.h)
      throw RangeError("Reflection sample outside the scene");
    const scale = r.mode === "half" ? 2 : 1;
    return sample(this.device, r.hits, Math.floor(x / scale), Math.floor(y / scale), this.memory);
  }
  destroy() {
    if (this.destroyed) return;
    this.clear();
    this.pipelines = undefined;
    this.destroyed = true;
  }
}
