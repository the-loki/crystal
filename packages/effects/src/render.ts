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
  #values = new Float32Array(20);
  #data: Float32Array<ArrayBuffer>;
  #queue: GPUQueue;
  #dead = false;

  constructor(device: GPUDevice, format: GPUTextureFormat, capacity = 2048) {
    if (
      !Number.isSafeInteger(capacity) ||
      capacity < 1 ||
      capacity * 32 > device.limits.maxBufferSize
    )
      throw RangeError("Invalid renderer capacity");
    this.#pipeline = pipeline(device, format);
    this.#data = new Float32Array(8 * capacity);
    this.#queue = device.queue;
    this.#uniform = device.createBuffer({
      size: 80,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    this.#instances = device.createBuffer({
      size: this.#data.byteLength,
      usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    this.#group = device.createBindGroup({
      layout: this.#pipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: this.#uniform } }],
    });
  }

  #pack(pool: ParticlePool) {
    const data = this.#data;
    let i = 0;
    pool.each((p) => {
      const t = p.age / p.life;
      data[i++] = p.x;
      data[i++] = p.y;
      data[i++] = p.z;
      data[i++] = p.startSize + (p.endSize - p.startSize) * t;
      data[i++] = p.color[0];
      data[i++] = p.color[1];
      data[i++] = p.color[2];
      data[i++] = p.opacity * (1 - t * t);
    });
    this.#queue.writeBuffer(this.#instances, 0, data, 0, i);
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
    if (alive * 8 > this.#data.length) throw RangeError("Too many particles for this renderer");
    if (viewProjection.length !== 16 || width <= 0 || height <= 0)
      throw RangeError("Invalid projection");
    this.#values.set(viewProjection);
    this.#values[16] = width;
    this.#values[17] = height;
    this.#queue.writeBuffer(this.#uniform, 0, this.#values);
    this.#pack(pool);
    const pass = encoder.beginRenderPass({
      label: "Particles",
      colorAttachments: [{ view, loadOp: "load", storeOp: "store" }],
    });
    pass.setPipeline(this.#pipeline);
    pass.setBindGroup(0, this.#group);
    pass.setVertexBuffer(0, this.#instances);
    pass.draw(6, alive);
    pass.end();
  }

  destroy() {
    this.#dead = true;
    this.#uniform.destroy();
    this.#instances.destroy();
  }
}
