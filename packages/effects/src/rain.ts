import { timedPass } from "@crystal/graph";
import { type Memory, ResourceScope } from "@crystal/resources";
import type { Vector } from "./pool.ts";
import { rainShader } from "./rain-shader.ts";

const stride = 48;
export const rainBytes = 48 * 4;
const maxDrops = 262144;

export interface RainFrame {
  eye: Vector;
  time: number;
  strength: number;
  velocity?: Vector;
  wind?: readonly [number, number];
  speed?: number;
  radius?: number;
  shutter?: number;
  maxLength?: number;
  width?: number;
}

function scalar(n: number, lo: number, hi: number) {
  if (!Number.isFinite(n) || n < lo || n > hi) throw RangeError("Invalid rain parameter");
  return n;
}

export function rainMesh(drops: number) {
  if (!Number.isInteger(drops) || drops < 1 || drops > maxDrops)
    throw RangeError("Invalid rain capacity");
  const indices = new Uint32Array(drops * 6);
  for (let i = 0; i < drops; i++) {
    const a = i * 4;
    indices.set([a, a + 1, a + 2, a + 2, a + 1, a + 3], i * 6);
  }
  return { indices, vertices: new Float32Array(drops * stride) };
}

export function packRain(
  data: Float32Array,
  {
    eye,
    time,
    strength,
    velocity = [0, 0, 0],
    wind = [2, 1],
    speed = 12,
    radius = 32,
    shutter = 1 / 90,
    maxLength = 1.6,
    width = 0.00076,
  }: RainFrame,
) {
  if (eye.length !== 3 || velocity.length !== 3 || wind.length !== 2)
    throw RangeError("Invalid rain vectors");
  scalar(time, -1e9, 1e9);
  data[0] = scalar(wind[0], -800, 800);
  data[1] = -scalar(speed, 0.01, 500);
  data[2] = scalar(wind[1], -800, 800);
  for (let i = 0; i < 3; i++) {
    scalar(eye[i], -1e9, 1e9);
    data[4 + i] = scalar(velocity[i], -1e5, 1e5);
  }
  data[7] = scalar(strength, 0, 1);
  data[8] = scalar(radius, 4, 4096);
  data[9] = scalar(shutter, 0.00001, 0.5);
  data[10] = scalar(maxLength, 0.005, 32);
  data[11] = scalar(width, 0.00001, 0.025);
  // Reduce the travel modulo the field in double precision before uploading.
  // Camera jumps then preserve all particles in the region of overlap.
  for (let i = 0; i < 8; i++) {
    const offset = 16 + i * 4;
    data[offset + 3] = 0.73 + i * 0.076;
    for (let c = 0; c < 3; c++) {
      const cycle = (time * data[c] * data[offset + 3] - eye[c]) / (2 * radius);
      data[offset + c] = cycle - Math.floor(cycle);
    }
  }
}

interface Options {
  seed?: number;
  memory?: Memory;
}

export interface RainField {
  encode(encoder: GPUCommandEncoder, frame: RainFrame): boolean;
  inspect(): {
    closed: boolean;
    drops: number;
    updates: number;
    seed: number;
    vertexBytes: number;
    bytes: number;
  };
  destroy(): void;
}

export function createRain(
  device: GPUDevice,
  vertices: GPUBuffer,
  { seed = 1, memory }: Options = {},
): RainField {
  const drops = vertices.size / (4 * stride);
  if (
    !(vertices.usage & GPUBufferUsage.STORAGE) ||
    !Number.isInteger(drops) ||
    drops < 1 ||
    drops > maxDrops ||
    vertices.size > device.limits.maxStorageBufferBindingSize
  )
    throw RangeError("Rain requires a writable quad vertex buffer");
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)
    throw RangeError("Invalid rain seed");
  return ResourceScope.build((scope) => {
    const ram = memory?.reserve("Rain parameters", { ram: rainBytes });
    let closed = false,
      updates = 0;
    scope.defer(() => {
      closed = true;
      ram?.release();
    });
    const gpu = memory?.reserve("Rain uniform", { vram: rainBytes });
    if (gpu) scope.defer(() => gpu.release(device.queue.onSubmittedWorkDone()));
    const data = new Float32Array(rainBytes / 4);
    new Uint32Array(data.buffer).set([drops, seed], 12);
    const params = scope.own(
      device.createBuffer({
        label: "Rain parameters",
        size: rainBytes,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      }),
    );
    const pipeline = device.createComputePipeline({
      layout: "auto",
      label: "Rain streaks",
      compute: {
        module: device.createShaderModule({ label: "Rain", code: rainShader }),
        entryPoint: "streaks",
      },
    });
    const group = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: params } },
        { binding: 1, resource: { buffer: vertices } },
      ],
    });
    const encoders = new WeakSet<GPUCommandEncoder>();
    function encode(encoder: GPUCommandEncoder, frame: RainFrame) {
      if (closed) throw Error("Rain field closed");
      packRain(data, frame);
      if (!data[7]) return false;
      if (encoders.has(encoder)) throw Error("Use one rain field per view");
      encoders.add(encoder);
      device.queue.writeBuffer(params, 0, data);
      const pass = encoder.beginComputePass(timedPass(encoder, { label: "Rain streaks" }));
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, group);
      pass.dispatchWorkgroups(Math.ceil(drops / 64));
      pass.end();
      updates++;
      return true;
    }
    return {
      encode,
      inspect: () => ({
        closed,
        drops,
        updates,
        seed,
        vertexBytes: vertices.size,
        bytes: closed ? 0 : rainBytes,
      }),
    };
  });
}
