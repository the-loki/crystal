import type { Optional } from "@crystal/core";
import { onFrameAbort } from "@crystal/gpu";
import { timedPass } from "@crystal/graph";
import type { SunFilter } from "@crystal/renderer";
import { type Memory, ResourceScope } from "@crystal/resources";
import { integrateShadows, shadowSampling } from "./cloud-shadow-shader.ts";
import type { Atmosphere } from "./index.ts";
export interface CloudShadowOptions {
  memory?: Memory;
  size?: number;
  /** Horizontal width, in metres. */
  span?: number;
  steps?: number;
  strength?: number;
}
const uniforms = 48;
function allocate(device: GPUDevice, size: number, memory?: Memory) {
  return ResourceScope.build((scope) => {
    const bytes = size * size * 4 + uniforms;
    const ticket = memory?.reserve("Projected cloud transmission", { vram: bytes, ram: uniforms });
    if (ticket) scope.defer(() => ticket.release(device.queue.onSubmittedWorkDone()));
    const field = scope
      .own(
        device.createTexture({
          label: "Cloud transmission",
          size: [size, size],
          format: "rgba8unorm",
          usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING,
        }),
      )
      .createView();
    const params = scope.own(
      device.createBuffer({
        label: "Cloud projection",
        size: uniforms,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      }),
    );
    const sampler = device.createSampler({ minFilter: "linear", magFilter: "linear" });
    const entries = [field, { buffer: params }, sampler].map((resource, i) => ({
      binding: i + 24,
      resource,
    }));
    return { field, params, entries, bytes };
  });
}
type Entries = readonly GPUBindGroupEntry[];
function projection(device: GPUDevice, storage: ReturnType<typeof allocate>, size: number) {
  const label = "Cloud shadows";
  const module = device.createShaderModule({ label, code: integrateShadows });
  const pipeline = device.createComputePipeline({ label, layout: "auto", compute: { module } });
  let last: Optional<{ source: Entries; group: GPUBindGroup }>;
  return (encoder: GPUCommandEncoder, source: Entries) => {
    if (last?.source !== source) {
      const group = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
          source[0],
          { binding: 1, resource: storage.field },
          { binding: 2, resource: { buffer: storage.params } },
          source[4],
          source[5],
        ],
      });
      last = { source, group };
    }
    const pass = encoder.beginComputePass(timedPass(encoder, { label }));
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, last.group);
    pass.dispatchWorkgroups(Math.ceil(size / 8), Math.ceil(size / 8));
    pass.end();
  };
}

export class CloudShadows implements SunFilter {
  readonly wgsl = shadowSampling(2);
  readonly layout: readonly GPUBindGroupLayoutEntry[];
  readonly screen;
  readonly entries;
  private readonly device: GPUDevice;
  private readonly sky: Atmosphere;
  private readonly storage;
  private readonly values = new Float32Array(uniforms / 4);
  private readonly size: number;
  private readonly span: number;
  private readonly steps: number;
  private strength = 1;
  private builds = 0;
  private revision = -1;
  private enabled = false;
  private closed = false;
  private program: Optional<ReturnType<typeof projection>>;
  private readonly recorded = new WeakSet<GPUCommandEncoder>();
  constructor(
    device: GPUDevice,
    sky: Atmosphere,
    { memory, size = 512, span = 32768, steps = 24, strength = 0.84 }: CloudShadowOptions = {},
  ) {
    if (
      !Number.isInteger(size) ||
      size < 8 ||
      size > Math.min(4096, device.limits.maxTextureDimension2D)
    )
      throw RangeError("Invalid cloud shadow resolution");
    if (!(span >= 1 && span <= 1000000)) throw RangeError("Invalid projected span");
    if (!Number.isInteger(steps) || steps % 4 || steps < 4 || steps > 96)
      throw RangeError("Expected 4 to 96 samples in groups of four");
    this.device = device;
    this.sky = sky;
    this.size = size;
    this.span = span;
    this.steps = steps;
    this.configure({ strength });
    const visibility = GPUShaderStage.FRAGMENT;
    this.layout = [
      { binding: 24, visibility, texture: {} },
      { binding: 25, visibility, buffer: {} },
      { binding: 26, visibility, sampler: {} },
    ];
    this.storage = allocate(device, size, memory);
    this.entries = this.storage.entries;
    this.screen = { wgsl: shadowSampling(0), entries: this.entries };
  }
  configure({ strength }: { strength: number }) {
    if (this.closed) throw Error("Cloud shadows were destroyed");
    if (!(strength >= 0 && strength <= 1)) throw RangeError("Invalid cloud shadow strength");
    if (strength !== this.strength) this.revision = -1;
    this.strength = strength;
  }
  check() {
    if (this.closed || this.revision < 0) throw Error("Update cloud shadows before drawing");
  }
  update(encoder: GPUCommandEncoder) {
    if (this.closed) throw Error("Cloud shadows were destroyed");
    const sky = this.sky;
    const weather = sky.cloudInputs();
    const [dx, dy, dz] = sky.environment().sunDirection;
    const enabled = !!(weather && this.strength && dy > 0.03 && weather.coverage);
    const next = enabled && weather ? weather.revision : 0;
    if (!enabled && this.revision === 0) return;
    const unit = weather ? weather.metersPerUnit * 0.001 : 0;
    const params = this.values;
    const x = weather ? weather.observer[0] * unit : 0;
    const z = weather ? weather.observer[1] * unit : 0;
    if (
      this.revision === next &&
      params[3] === Math.fround(unit) &&
      Math.fround(params[0] - x) === params[8] &&
      Math.fround(params[1] - z) === params[9]
    )
      return;
    if (this.recorded.has(encoder))
      throw Error("Change a cloud projection only once per submission");
    this.recorded.add(encoder);
    const span = this.span * 0.001;
    const snap = (coordinate: number) =>
      Math.round(coordinate / (span / this.size)) * (span / this.size);
    params.fill(0);
    if (enabled && weather) {
      const u = dx / dy,
        v = dz / dy;
      const t = Math.min(1, (dy - 0.03) / 0.09);
      params.set([
        snap(x + weather.base * u),
        snap(z + weather.base * v),
        1 / span,
        unit,
        u,
        v,
        weather.base,
        1 / weather.thickness,
      ]);
      params.set(
        [params[0] - x, params[1] - z, this.strength * t * t * (3 - 2 * t), this.steps / 4],
        8,
      );
      this.program ??= projection(this.device, this.storage, this.size);
    }
    this.device.queue.writeBuffer(this.storage.params, 0, params);
    if (enabled && weather && this.program) {
      this.program(encoder, weather.entries);
      this.builds++;
    }
    this.revision = next;
    this.enabled = enabled;
    onFrameAbort(encoder, () => {
      if (enabled) this.builds--;
      this.revision = -1;
      this.enabled = false;
    });
  }
  inspect() {
    return {
      builds: this.builds,
      enabled: this.enabled,
      ready: this.revision >= 0,
      size: this.size,
      span: this.span,
      steps: this.steps,
      strength: this.strength,
      vram: this.closed ? 0 : this.storage.bytes,
      destroyed: this.closed,
    };
  }
  destroy() {
    if (this.closed) return;
    this.closed = true;
    this.revision = -1;
    this.enabled = false;
    this.program = undefined;
    this.storage.destroy();
  }
}
