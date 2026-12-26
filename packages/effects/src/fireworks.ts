import type { Optional } from "@crystal/core";
import type { Memory, Reservation } from "@crystal/resources";
import type { Vector } from "./pool.ts";
import { fireworkShader, instancesPerShell, maxShells } from "./trails.ts";

export interface Firework {
  origin: Vector;
  age: number;
  color: Vector;
  radius: number;
  seed: number;
  willow?: number;
}

type Options = { memory?: Memory; msaa?: boolean; motion?: boolean; sparkScale?: number };
const bytes = 80 + maxShells * 48;

function pipeline(device: GPUDevice, format: GPUTextureFormat, { motion, msaa }: Options) {
  if (msaa && motion) throw RangeError("Motion vectors require single sampling");
  const module = device.createShaderModule({ label: "Firework trails", code: fireworkShader });
  const targets: GPUColorTargetState[] = [
    {
      format,
      blend: {
        color: { srcFactor: "one", dstFactor: "one" },
        alpha: { srcFactor: "zero", dstFactor: "one" },
      },
    },
  ];
  if (motion) targets.push({ format: "rg16float", writeMask: 0 });
  return device.createRenderPipeline({
    label: "Firework trails",
    layout: "auto",
    multisample: { count: msaa ? 4 : 1 },
    vertex: { module },
    fragment: { module, targets },
    depthStencil: {
      format: motion ? "depth32float" : "depth24plus",
      depthWriteEnabled: false,
      depthCompare: "less-equal",
    },
  });
}

function write(output: Float32Array, offset: number, item: Firework) {
  const { origin, age, color, radius, seed, willow = 0 } = item;
  if (radius <= 0 || willow < 0 || willow > 1 || origin.length !== 3 || color.length !== 3)
    throw RangeError("Invalid firework shape");
  output.set(origin, offset);
  output[offset + 3] = age;
  output.set(color, offset + 4);
  output[offset + 7] = radius;
  output[offset + 8] = seed;
  output[offset + 9] = willow;
}

export class FireworkRenderer {
  static readonly bytes = bytes;
  readonly #pipeline: GPURenderPipeline;
  readonly #group: GPUBindGroup;
  readonly #buffer: GPUBuffer;
  readonly #queue: GPUQueue;
  readonly #ram: Optional<Reservation>;
  readonly #vram: Optional<Reservation>;
  #values: Float32Array<ArrayBuffer>;

  constructor(device: GPUDevice, format: GPUTextureFormat, options: Options = {}) {
    this.#queue = device.queue;
    this.#ram = options.memory?.reserve("Firework data", { ram: bytes });
    let buffer: Optional<GPUBuffer>;
    try {
      this.#vram = options.memory?.reserve("Firework uniforms", { vram: bytes });
      this.#pipeline = pipeline(device, format, options);
      this.#values = new Float32Array(bytes / 4);
      this.#values[18] = options.sparkScale ?? 1;
      if (!Number.isFinite(this.#values[18]) || this.#values[18] <= 0)
        throw RangeError("Invalid spark scale");
      this.#buffer = buffer = device.createBuffer({
        label: "Firework uniforms",
        size: bytes,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.UNIFORM,
      });
      this.#group = device.createBindGroup({
        layout: this.#pipeline.getBindGroupLayout(0),
        entries: [{ binding: 0, resource: { buffer } }],
      });
    } catch (error) {
      buffer?.destroy();
      this.#ram?.release();
      this.#vram?.release();
      throw error;
    }
  }

  draw(
    pass: GPURenderPassEncoder,
    projection: Float32Array,
    width: number,
    height: number,
    shells: readonly Firework[],
  ) {
    const data = this.#values;
    if (!data.length) throw Error("Firework renderer was destroyed");
    if (!shells.length) return;
    if (projection.length !== 16 || width <= 0 || height <= 0 || shells.length > maxShells)
      throw RangeError("Invalid firework frame");
    data.set(projection);
    data[16] = width;
    data[17] = height;
    for (let i = 0; i < shells.length; i++) write(data, 20 + i * 12, shells[i]);
    const end = 20 + shells.length * 12;
    for (let i = 0; i < end; i++)
      if (!Number.isFinite(data[i])) throw RangeError("Invalid firework value");
    this.#queue.writeBuffer(this.#buffer, 0, data, 0, end);
    pass.setPipeline(this.#pipeline);
    pass.setBindGroup(0, this.#group);
    pass.draw(6, shells.length * instancesPerShell);
  }

  destroy() {
    if (!this.#values.length) return;
    this.#values = new Float32Array(0);
    this.#ram?.release();
    this.#buffer.destroy();
    this.#vram?.release(this.#queue.onSubmittedWorkDone());
  }
}
