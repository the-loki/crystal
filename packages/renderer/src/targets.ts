import type { Optional } from "@crystal/core";
import { type Memory, textureBytes } from "@crystal/resources";
import { Allocation } from "./allocation.ts";
import type { Frame } from "./types.ts";

export class Targets {
  private current: Optional<{
    depth: GPUTexture;
    color: Optional<GPUTexture>;
    velocity: Optional<GPUTexture>;
    allocation: Allocation;
  }>;
  private readonly device: GPUDevice;
  private readonly format: GPUTextureFormat;
  private readonly memory: Optional<Memory>;
  private readonly motion: boolean;
  private readonly sampled: boolean;

  constructor(
    device: GPUDevice,
    format: GPUTextureFormat,
    motion: boolean,
    sampled: boolean,
    memory?: Memory,
  ) {
    this.device = device;
    this.format = format;
    this.memory = memory;
    this.motion = motion;
    this.sampled = sampled;
  }

  private resize(width: number, height: number, sampleCount: number) {
    const bytes = (format: GPUTextureFormat) =>
      textureBytes({ width, height, format, sampleCount });
    const msaa = sampleCount > 1;
    const depthFormat = this.motion ? "depth32float" : "depth24plus";
    const allocation = new Allocation(this.device, this.memory, "Forward attachments", {
      vram:
        bytes(depthFormat) +
        (msaa ? bytes(this.format) : 0) +
        (this.motion ? bytes("rg16float") : 0),
    });
    const make = (format: GPUTextureFormat, sample = false) =>
      allocation.texture({
        label: format,
        size: [width, height],
        sampleCount,
        format,
        usage:
          GPUTextureUsage.RENDER_ATTACHMENT |
          (this.motion ? GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC : 0) |
          (sample ? GPUTextureUsage.TEXTURE_BINDING : 0),
      });
    try {
      const depth = make(depthFormat, this.sampled);
      const velocity = this.motion ? make("rg16float") : undefined;
      const color = msaa ? make(this.format) : undefined;
      this.destroy();
      return { depth, color, velocity, allocation };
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
    const { depth, color, velocity } = this.current;
    const attachment: GPURenderPassColorAttachment = color
      ? {
          view: color.createView(),
          resolveTarget: target,
          loadOp: "clear",
          storeOp: "discard",
        }
      : { view: target, loadOp: "clear", storeOp: "store" };
    const colorAttachments = [attachment];
    if (velocity)
      colorAttachments.push({ view: velocity.createView(), loadOp: "clear", storeOp: "store" });
    return {
      label: "Forward",
      colorAttachments,
      depthStencilAttachment: {
        view: depth.createView(),
        depthLoadOp: "clear",
        depthClearValue: 1,
        depthStoreOp: velocity ? "store" : "discard",
      },
    };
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
