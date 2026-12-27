import type { TemporalInputs } from "@crystal/renderer";
import type { Memory } from "@crystal/resources";
import { resolve } from "./shaders.ts";
import { TemporalView } from "./view.ts";

export { TemporalUpscaler } from "./upscale.ts";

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

export class TemporalAA extends TemporalView {
  constructor(device: GPUDevice, options: { memory?: Memory } = {}) {
    super(device, options.memory, "TAA", resolve);
  }

  jitter(): readonly [number, number] {
    this.active();
    const [x, y] = phases[this.phase];
    return [(x - 3.5) / 8, y / 9 - 0.5];
  }

  resolve(encoder: GPUCommandEncoder, color: GPUTexture, inputs: TemporalInputs) {
    this.encode(encoder, color, inputs, color, phases.length);
  }
}
