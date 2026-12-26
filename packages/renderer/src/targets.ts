import type { Optional } from "@crystal/core";
import { type Memory, textureBytes } from "@crystal/resources";
import { Allocation } from "./allocation.ts";
import type { Frame } from "./types.ts";

export class Targets {
  private current: Optional<{
    depth: GPUTexture;
    color: Optional<GPUTexture>;
    allocation: Allocation;
  }>;
  private readonly device: GPUDevice;
  private readonly format: GPUTextureFormat;
  private readonly memory: Optional<Memory>;

  constructor(device: GPUDevice, format: GPUTextureFormat, memory?: Memory) {
    this.device = device;
    this.format = format;
    this.memory = memory;
  }

  private resize(width: number, height: number, sampleCount: number) {
    const bytes = (format: GPUTextureFormat) =>
      textureBytes({ width, height, format, sampleCount });
    const msaa = sampleCount > 1;
    const allocation = new Allocation(this.device, this.memory, "Forward depth and MSAA color", {
      vram: bytes("depth24plus") + (msaa ? bytes(this.format) : 0),
    });
    const make = (format: GPUTextureFormat) =>
      allocation.texture({
        label: format,
        size: [width, height],
        sampleCount,
        format,
        usage: GPUTextureUsage.RENDER_ATTACHMENT,
      });
    try {
      const depth = make("depth24plus");
      const color = msaa ? make(this.format) : undefined;
      this.destroy();
      return { depth, color, allocation };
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
    const { depth, color } = this.current;
    const attachment: GPURenderPassColorAttachment = color
      ? {
          view: color.createView(),
          resolveTarget: target,
          loadOp: "clear",
          storeOp: "discard",
        }
      : { view: target, loadOp: "clear", storeOp: "store" };
    return {
      label: "Forward",
      colorAttachments: [attachment],
      depthStencilAttachment: {
        view: depth.createView(),
        depthLoadOp: "clear",
        depthClearValue: 1,
        depthStoreOp: "discard",
      },
    };
  }
  destroy() {
    this.current?.allocation.destroy();
    this.current = undefined;
  }
}
