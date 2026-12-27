import type { Optional } from "@crystal/core";
import type { Memory } from "@crystal/resources";
import type { SceneView } from "./index.ts";
import { bytes, inspectionProgram } from "./inspection-gpu.ts";

const channels = ["off", "depth", "normal", "roughness", "fresnel", "indirect", "motion"] as const;
export interface Inspection {
  mode: (typeof channels)[number];
  /** Fraction of the frame retained at the left edge. */
  split: number;
  /** World-space distance at the warm end of the logarithmic depth ramp. */
  range: number;
  /** Scale applied to indirect radiance and velocity. */
  gain: number;
}

export class SurfaceInspector {
  readonly modes: readonly Inspection["mode"][];
  private readonly device: GPUDevice;
  private readonly format: GPUTextureFormat;
  private readonly view: SceneView;
  private readonly memory: Optional<Memory>;
  private settings: Inspection = { mode: "off", split: 0, range: 1000, gain: 1 };
  private detach: Optional<() => void>;
  private destroyed = false;

  constructor(
    device: GPUDevice,
    format: GPUTextureFormat,
    view: SceneView,
    { memory }: { memory?: Memory } = {},
  ) {
    if (!view.surfaceData) throw Error("Inspection requires a view with surface data");
    this.modes = Object.freeze(channels.filter((c) => c !== "motion" || !!view.temporal));
    this.device = device;
    this.format = format;
    this.view = view;
    this.memory = memory;
  }
  private attach() {
    const program = inspectionProgram(this.device, this.format, this.view, this.memory);
    const reads = ["gradedInspection", "depth", "indirect", "normalRoughness"];
    if (this.view.temporal) reads.push("motion");
    try {
      const remove = this.view.graph.use("surfaceInspection", (passes) => [
        ...passes.map((p) =>
          p.writes?.includes("screen")
            ? { ...p, writes: p.writes.map((r) => (r === "screen" ? "gradedInspection" : r)) }
            : p,
        ),
        {
          name: "Surface inspection",
          reads,
          writes: ["screen"],
          run: (ctx) => program.draw(ctx, this.settings, channels.indexOf(this.settings.mode)),
        },
      ]);
      return () => {
        remove();
        program.destroy();
      };
    } catch (error) {
      program.destroy();
      throw error;
    }
  }
  configure(patch: Partial<Inspection>) {
    if (this.destroyed) throw Error("Surface inspector was destroyed");
    const { mode, split, range, gain } = { ...this.settings, ...patch };
    if (!this.modes.includes(mode)) throw RangeError("Unsupported surface inspection mode");
    if (!Number.isFinite(split) || split < 0 || split > 1)
      throw RangeError("Expected a comparison split in 0..1");
    if (!Number.isFinite(range) || range < 1 || range > 1e6)
      throw RangeError("Expected an inspection range in 1..1000000");
    if (!Number.isFinite(gain) || gain < 0.01 || gain > 1000)
      throw RangeError("Expected an inspection gain in 0.01..1000");
    if (mode === "off") {
      this.detach?.();
      this.detach = undefined;
    } else {
      this.detach ??= this.attach();
    }
    this.settings = { mode, split, range, gain };
  }
  inspect() {
    return {
      ...this.settings,
      active: !!this.detach,
      bytes: this.detach ? bytes : 0,
      destroyed: this.destroyed,
    };
  }
  destroy() {
    if (this.destroyed) return;
    this.configure({ mode: "off" });
    this.destroyed = true;
  }
}
