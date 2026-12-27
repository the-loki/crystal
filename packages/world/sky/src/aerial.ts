import type { Optional } from "@crystal/core";
import { onFrameAbort } from "@crystal/gpu";
import type { Memory } from "@crystal/resources";
import type { SceneView } from "@crystal/view";
import {
  type AerialInputs,
  allocate,
  bindings,
  programs,
  relativeMatrix,
  validate,
} from "./aerial-gpu.ts";
import { type AerialOptions, aerialSettings } from "./aerial-settings.ts";
import type { Atmosphere } from "./index.ts";

export type { AerialInputs } from "./aerial-gpu.ts";
export {
  type AerialMode,
  type AerialOptions,
  aerialSettings,
  aerialSize,
} from "./aerial-settings.ts";

export class AerialClouds {
  private readonly device: GPUDevice;
  private readonly sky: Atmosphere;
  private readonly memory: Optional<Memory>;
  private settings: Required<AerialOptions>;
  private resources: Optional<ReturnType<typeof allocate>>;
  private readonly pipelines = new Map<number, ReturnType<typeof programs>>();
  private groups: Optional<ReturnType<typeof bindings>>;
  private readonly recorded = new WeakSet<GPUCommandEncoder>();
  private attachment: Optional<{ view: SceneView; detach: () => void }>;
  private valid = false;
  private destroyed = false;
  private frame = 0;

  constructor(
    device: GPUDevice,
    sky: Atmosphere,
    { memory, ...options }: AerialOptions & { memory?: Memory } = {},
  ) {
    this.device = device;
    this.sky = sky;
    this.memory = memory;
    this.settings = aerialSettings(options);
  }

  private active() {
    if (this.destroyed) throw Error("Aerial clouds were destroyed");
  }

  private clear() {
    this.valid = false;
    this.groups = undefined;
    this.resources?.destroy();
    this.resources = undefined;
  }

  configure(options: AerialOptions = {}) {
    this.active();
    const next = aerialSettings({ ...this.settings, ...options });
    if (next.mode === this.settings.mode && next.steps === this.settings.steps) return;
    this.valid = false;
    if (next.mode !== this.settings.mode) this.clear();
    this.settings = next;
    this.attachment?.view.reset();
  }

  private prepare({ width, height }: GPUTexture) {
    const previous = this.resources;
    if (previous && previous.w === width && previous.h === height) return previous;
    const resource = allocate(this.device, width, height, this.settings.mode, this.memory);
    this.clear();
    this.resources = resource;
    return resource;
  }

  private readonly abort = () => {
    this.valid = false;
    this.frame--;
  };

  render(encoder: GPUCommandEncoder, hdr: GPUTexture, inputs: AerialInputs) {
    this.active();
    this.valid = false;
    const { mode, steps } = this.settings;
    if (mode === "off") return;
    if (this.recorded.has(encoder))
      throw Error("Aerial clouds can only composite one view per submission");
    const weather = this.sky.cloudInputs();
    if (!weather) return this.clear();
    validate(hdr, inputs);
    const relative = relativeMatrix(inputs.camera);
    const { depth, preExposure } = inputs;
    const resource = this.prepare(hdr);
    if (!this.groups?.matches(hdr, depth, weather.entries)) {
      const key = mode === "half" ? -depth.sampleCount : depth.sampleCount;
      let pipelines = this.pipelines.get(key);
      if (!pipelines) {
        pipelines = programs(this.device, depth.sampleCount, mode === "half", !!weather.layer);
        this.pipelines.set(key, pipelines);
      }
      this.groups = bindings(
        this.device,
        resource,
        pipelines,
        hdr,
        depth,
        weather.entries,
        weather.layer,
      );
    }
    resource.values.set(relative);
    resource.values.set([weather.metersPerUnit * 0.001, preExposure, steps], 16);
    this.device.queue.writeBuffer(resource.camera, 0, resource.values);
    this.groups.record(encoder);
    this.recorded.add(encoder);
    this.valid = true;
    this.frame++;
    onFrameAbort(encoder, this.abort);
  }

  attach(view: SceneView) {
    this.active();
    if (this.attachment) throw Error("Aerial clouds are already attached");
    const remove = view.graph.use("aerial", (passes) => {
      const resolve =
        passes.find((p) => p.writes?.includes("foreground")) ??
        passes.find((p) => p.writes?.includes("resolved")) ??
        passes.find((p) => p.writes?.includes("screen"));
      const color = resolve?.reads?.[0];
      if (!color) throw Error("Aerial clouds require an HDR scene");
      return [
        ...passes.map((p) =>
          p === resolve ? { ...p, reads: ["clouded", ...(p.reads?.slice(1) ?? [])] } : p,
        ),
        {
          name: "Aerial clouds",
          reads: [color, "depth"],
          writes: ["clouded"],
          run: ({ encoder, hdr }) => this.render(encoder, hdr, view.renderer.screenInputs()),
        },
      ];
    });
    const detach = () => {
      if (this.attachment?.detach !== detach) return;
      remove();
      this.attachment = undefined;
      this.clear();
    };
    this.attachment = { view, detach };
    return detach;
  }

  inspect() {
    const r = this.resources;
    return {
      settings: { ...this.settings },
      attached: Boolean(this.attachment),
      valid: this.valid,
      frame: this.frame,
      destroyed: this.destroyed,
      width: r?.w ?? 0,
      height: r?.h ?? 0,
      rayWidth: r?.dims.width ?? 0,
      rayHeight: r?.dims.height ?? 0,
      layerBytes: r?.dims.layerBytes ?? 0,
      uniformBytes: r?.dims.uniformBytes ?? 0,
    };
  }

  destroy() {
    if (this.destroyed) return;
    this.attachment?.detach();
    this.clear();
    this.pipelines.clear();
    this.destroyed = true;
  }
}
