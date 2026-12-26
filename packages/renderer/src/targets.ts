import type { Optional } from "@crystal/core";
import type { Frame } from "./types.ts";

export class Targets {
  private depth: Optional<GPUTexture>;
  private color: Optional<GPUTexture>;
  private readonly device: GPUDevice;
  private readonly format: GPUTextureFormat;
  constructor(device: GPUDevice, format: GPUTextureFormat) {
    this.device = device;
    this.format = format;
  }

  attachment(
    target: GPUTextureView,
    { width, height, msaa = true }: Frame,
  ): GPURenderPassDescriptor {
    const sampleCount = msaa ? 4 : 1;
    if (
      this.depth?.width !== width ||
      this.depth.height !== height ||
      this.depth.sampleCount !== sampleCount
    ) {
      this.destroy();
      const make = (format: GPUTextureFormat) =>
        this.device.createTexture({
          label: format,
          size: [width, height],
          sampleCount,
          format,
          usage: GPUTextureUsage.RENDER_ATTACHMENT,
        });
      this.depth = make("depth24plus");
      this.color = msaa ? make(this.format) : undefined;
    }
    const attachment: GPURenderPassColorAttachment = this.color
      ? {
          view: this.color.createView(),
          resolveTarget: target,
          loadOp: "clear",
          storeOp: "discard",
        }
      : { view: target, loadOp: "clear", storeOp: "store" };
    return {
      label: "Forward",
      colorAttachments: [attachment],
      depthStencilAttachment: {
        view: this.depth.createView(),
        depthLoadOp: "clear",
        depthClearValue: 1,
        depthStoreOp: "discard",
      },
    };
  }
  destroy() {
    this.depth?.destroy();
    this.color?.destroy();
  }
}
