import type { Optional } from "@crystal/core";
import { timedPass } from "@crystal/graph";
import type { Memory, Reservation } from "@crystal/resources";
import type { ParticlePool } from "./pool.ts";

const shader = `
struct Camera{
  matrix:mat4x4f,
  size:vec2f,
};
@group(0) @binding(0) var<uniform> camera:Camera;

struct Varying {
  @builtin(position) clip:vec4f,
  @location(0) uv:vec2f,
  @location(1) color:vec4f,
};

@vertex fn vertex(@builtin(vertex_index) i:u32, @location(0) point:vec4f, @location(1) color:vec4f)->Varying{
  let coord=array<vec2f,6>(vec2f(-1,-1),vec2f(1,-1),vec2f(1,1),vec2f(-1,-1),vec2f(1,1),vec2f(-1,1))[i];
  let pos=camera.matrix*vec4f(point.xyz,1);
  return Varying(pos+vec4f(coord*point.w*pos.w/camera.size,0,0),coord,color);
}

@fragment fn fragment(input:Varying)->@location(0) vec4f {
  let uv=abs(input.uv);
  let r=dot(uv,uv);
  let disc=exp2(-12.0*r);
  let streak=exp2(-40.0*min(uv.x,uv.y))*(1.-smoothstep(.08,.9,r));
  let glow=disc+.48*streak+.2*max(0.,1.-r);
  return vec4f(input.color.rgb, input.color.a*min(1.,glow));
}
`;

function pipeline(device: GPUDevice, format: GPUTextureFormat) {
  const module = device.createShaderModule({ label: "Particle billboards", code: shader });
  return device.createRenderPipeline({
    label: "Additive particles",
    layout: "auto",
    vertex: {
      module,
      entryPoint: "vertex",
      buffers: [
        {
          arrayStride: 32,
          stepMode: "instance",
          attributes: [
            { shaderLocation: 0, offset: 0, format: "float32x4" },
            { shaderLocation: 1, offset: 16, format: "float32x4" },
          ],
        },
      ],
    },
    fragment: {
      module,
      entryPoint: "fragment",
      targets: [
        {
          format,
          blend: {
            color: { srcFactor: "src-alpha", dstFactor: "one" },
            alpha: { srcFactor: "zero", dstFactor: "one" },
          },
        },
      ],
    },
  });
}

export class ParticleRenderer {
  #pipeline: GPURenderPipeline;
  #uniform: GPUBuffer;
  #instances: GPUBuffer;
  #group: GPUBindGroup;
  #ram: Optional<Reservation>;
  #vram: Optional<Reservation>;
  #values: Float32Array<ArrayBuffer>;
  #data: Float32Array<ArrayBuffer>;
  #queue: GPUQueue;
  #dead = false;

  constructor(device: GPUDevice, format: GPUTextureFormat, capacity = 2048, memory?: Memory) {
    if (
      !Number.isSafeInteger(capacity) ||
      capacity < 1 ||
      capacity * 32 > device.limits.maxBufferSize
    )
      throw RangeError("Invalid renderer capacity");
    const bytes = 80 + capacity * 32;
    this.#queue = device.queue;
    this.#ram = memory?.reserve("Particle upload", { ram: bytes });
    let uniform: Optional<GPUBuffer>, instances: Optional<GPUBuffer>;
    try {
      this.#vram = memory?.reserve("Particle uniform and instances", { vram: bytes });
      this.#pipeline = pipeline(device, format);
      this.#values = new Float32Array(20);
      this.#data = new Float32Array(8 * capacity);
      this.#uniform = uniform = device.createBuffer({
        size: 80,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      });
      this.#instances = instances = device.createBuffer({
        size: this.#data.byteLength,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
      });
      this.#group = device.createBindGroup({
        layout: this.#pipeline.getBindGroupLayout(0),
        entries: [{ binding: 0, resource: { buffer: uniform } }],
      });
    } catch (error) {
      instances?.destroy();
      uniform?.destroy();
      this.#ram?.release();
      this.#vram?.release();
      throw error;
    }
  }

  render(
    encoder: GPUCommandEncoder,
    view: GPUTextureView,
    pool: ParticlePool,
    viewProjection: Float32Array,
    width: number,
    height: number,
  ) {
    if (this.#dead) throw Error("Particle renderer is destroyed");
    const { alive } = pool.inspect();
    if (!alive) return;
    const written = pool.writeInstances(this.#data);
    if (viewProjection.length !== 16 || width <= 0 || height <= 0)
      throw RangeError("Invalid projection");
    this.#values.set(viewProjection);
    this.#values[16] = width;
    this.#values[17] = height;
    this.#queue.writeBuffer(this.#uniform, 0, this.#values);
    this.#queue.writeBuffer(this.#instances, 0, this.#data, 0, written);
    const pass = encoder.beginRenderPass(
      timedPass(encoder, {
        label: "Particles",
        colorAttachments: [{ view, loadOp: "load", storeOp: "store" }],
      }),
    );
    pass.setPipeline(this.#pipeline);
    pass.setBindGroup(0, this.#group);
    pass.setVertexBuffer(0, this.#instances);
    pass.draw(6, alive);
    pass.end();
  }

  destroy() {
    if (this.#dead) return;
    this.#dead = true;
    this.#data = this.#values = new Float32Array(0);
    this.#ram?.release();
    this.#vram?.release(this.#queue.onSubmittedWorkDone());
    this.#uniform.destroy();
    this.#instances.destroy();
  }
}
