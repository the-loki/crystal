import type { Optional } from "@crystal/core";
import { type Memory, textureBytes } from "@crystal/resources";
import { Allocation } from "./allocation.ts";
import { type DepthMode, depthMode } from "./depth.ts";
import type { Frame, RendererOptions } from "./types.ts";

type SurfaceViews = {
  indirect: GPUTexture;
  normalRoughness: GPUTexture;
  indirectView: GPUTextureView;
  normalView: GPUTextureView;
};

export class Targets {
  private current: Optional<{
    depth: GPUTexture;
    depthView: GPUTextureView;
    color: Optional<GPUTextureView>;
    velocityView: Optional<GPUTextureView>;
    velocity: Optional<GPUTexture>;
    surfaces: Optional<SurfaceViews>;
    allocation: Allocation;
  }>;
  private readonly device: GPUDevice;
  private readonly format: GPUTextureFormat;
  private readonly memory: Optional<Memory>;
  private readonly motion: boolean;
  private readonly sampled: boolean;
  readonly retained: boolean;
  readonly extra: boolean;
  readonly mode: DepthMode;

  constructor(device: GPUDevice, format: GPUTextureFormat, options: RendererOptions) {
    this.device = device;
    this.mode = depthMode(options);
    this.format = format;
    this.memory = options.memory;
    this.motion = !!options.motion;
    this.extra = !!options.surfaceData;
    this.retained = !!options.sampleDepth || this.motion || this.extra;
    this.sampled = !!options.occlusion || this.retained;
  }

  private resize(width: number, height: number, sampleCount: number) {
    const bytes = (format: GPUTextureFormat) =>
      textureBytes({ width, height, format, sampleCount });
    const msaa = sampleCount > 1;
    const depthFormat = this.mode.format;
    const allocation = new Allocation(this.device, this.memory, "Forward attachments", {
      vram:
        bytes(depthFormat) +
        (msaa ? bytes(this.format) : 0) +
        (this.motion ? bytes("rg16float") : 0) +
        (this.extra ? bytes("rgba16float") + bytes("rgba8unorm") : 0),
    });
    const make = (format: GPUTextureFormat, sample = false, read = this.motion) =>
      allocation.texture({
        label: format,
        size: [width, height],
        sampleCount,
        format,
        usage:
          GPUTextureUsage.RENDER_ATTACHMENT |
          (read ? GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC : 0) |
          (sample ? GPUTextureUsage.TEXTURE_BINDING : 0),
      });
    try {
      const depth = make(depthFormat, this.sampled);
      const velocity = this.motion ? make("rg16float") : undefined;
      const color = msaa ? make(this.format).createView() : undefined;
      const depthView = depth.createView();
      const velocityView = velocity?.createView();
      let surfaces: Optional<SurfaceViews>;
      if (this.extra) {
        const indirect = make("rgba16float", true, true);
        const normalRoughness = make("rgba8unorm", true, true);
        surfaces = {
          indirect,
          normalRoughness,
          indirectView: indirect.createView(),
          normalView: normalRoughness.createView(),
        };
      }
      this.destroy();
      return { depth, depthView, color, velocity, velocityView, surfaces, allocation };
    } catch (error) {
      allocation.destroy();
      throw error;
    }
  }

  attachment(
    target: GPUTextureView,
    { width, height, msaa = true }: Frame,
  ): GPURenderPassDescriptor {
    const sampleCount = msaa ? 4 : 1;
    if (
      this.current?.depth.width !== width ||
      this.current.depth.height !== height ||
      this.current.depth.sampleCount !== sampleCount
    )
      this.current = this.resize(width, height, sampleCount);
    const { depthView, color, velocityView, surfaces } = this.current;
    const attachment: GPURenderPassColorAttachment = color
      ? {
          view: color,
          resolveTarget: target,
          loadOp: "clear",
          storeOp: "discard",
        }
      : { view: target, loadOp: "clear", storeOp: "store" };
    const colorAttachments = [attachment];
    if (velocityView)
      colorAttachments.push({ view: velocityView, loadOp: "clear", storeOp: "store" });
    if (surfaces)
      colorAttachments.push(
        { view: surfaces.indirectView, loadOp: "clear", storeOp: "store" },
        { view: surfaces.normalView, loadOp: "clear", storeOp: "store" },
      );
    return {
      label: "Forward",
      colorAttachments,
      depthStencilAttachment: {
        view: depthView,
        depthLoadOp: "clear",
        depthClearValue: this.mode.far,
        depthStoreOp: this.retained ? "store" : "discard",
      },
    };
  }
  surfaces() {
    const data = this.current?.surfaces;
    if (!data) return {};
    return { indirect: data.indirect, normalRoughness: data.normalRoughness };
  }
  depth() {
    if (!this.current) throw Error("Missing depth attachment");
    return this.current.depth;
  }

  inputs() {
    if (!this.current?.velocity) throw Error("Missing motion attachments");
    return { depth: this.current.depth, motion: this.current.velocity };
  }
  destroy() {
    this.current?.allocation.destroy();
    this.current = undefined;
  }
}
