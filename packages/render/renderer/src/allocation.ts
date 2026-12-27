import type { Optional } from "@crystal/core";
import type { Memory, Reservation, Size } from "@crystal/resources";

export class Allocation {
  readonly #resources: (GPUBuffer | GPUTexture)[] = [];
  readonly #device: GPUDevice;
  readonly #reservation: Optional<Reservation>;

  constructor(device: GPUDevice, memory: Optional<Memory>, label: string, cost: Size) {
    this.#device = device;
    this.#reservation = memory?.reserve(label, cost);
  }

  buffer(descriptor: GPUBufferDescriptor) {
    const buffer = this.#device.createBuffer(descriptor);
    this.#resources.push(buffer);
    return buffer;
  }

  texture(descriptor: GPUTextureDescriptor) {
    const texture = this.#device.createTexture(descriptor);
    this.#resources.push(texture);
    return texture;
  }

  destroy() {
    for (const resource of this.#resources) resource.destroy();
    this.#reservation?.release(
      this.#resources.length ? this.#device.queue.onSubmittedWorkDone() : undefined,
    );
    this.#resources.length = 0;
  }
}
