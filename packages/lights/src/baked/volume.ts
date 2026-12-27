import type { Optional } from "@crystal/core";
import type { Irradiance, Vec3 } from "@crystal/renderer";
import { type Memory, ResourceScope } from "@crystal/resources";
import { type IrradianceBrick, probeBytes, validatePoint, verify } from "./brick.ts";
import { evaluator, layout, lighting } from "./irradiance.ts";

export {
  bakeIrradiance,
  type IrradianceBake,
  type IrradianceBrick,
  sampleIrradiance,
} from "./brick.ts";

export interface IrradianceOptions {
  grid: Vec3;
  capacity: number;
  memory?: Memory;
}

export function irradianceSize({ grid, capacity }: IrradianceOptions) {
  const brickBytes = probeBytes(grid);
  if (!Number.isSafeInteger(capacity) || capacity < 1 || capacity > 32)
    throw RangeError("Expected 1 to 32 irradiance partitions");
  const controls = 16 + capacity * 32;
  return {
    grid: [...grid] as Vec3,
    capacity,
    brickBytes,
    ram: controls,
    vram: controls + brickBytes * capacity,
  };
}

function allocate(device: GPUDevice, options: IrradianceOptions) {
  const size = irradianceSize(options);
  const {
    grid: [x, y, z],
    capacity,
    ram,
    vram,
  } = size;
  if (Math.max(x * 6, y, z * capacity) > device.limits.maxTextureDimension3D)
    throw RangeError("Irradiance atlas exceeds device limits");
  return ResourceScope.build((scope) => {
    const ticket = options.memory?.reserve("Irradiance volume", { ram, vram });
    scope.defer(() => ticket?.release(device.queue.onSubmittedWorkDone()));
    const texture = scope.own(
      device.createTexture({
        label: "Directional irradiance",
        dimension: "3d",
        format: "rgba16float",
        size: [x * 6, y, z * capacity],
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
      }),
    );
    const controls = scope.own(
      device.createBuffer({
        label: "Irradiance partitions",
        size: ram,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      }),
    );
    const entries = [
      { binding: 20, resource: texture.createView() },
      { binding: 21, resource: { buffer: controls } },
    ];
    return { texture, controls, entries, size, values: new Float32Array(ram / 4) };
  });
}

export interface IrradianceSettings {
  intensity?: number;
  normalBias?: number;
}

function nonnegative(x: number, max: number) {
  return Number.isFinite(x) && x >= 0 && x <= max;
}
interface Cell {
  fade: number;
  min: Vec3;
  max: Vec3;
  slot: number;
}

export class IrradianceVolume implements Irradiance {
  readonly layout = layout();
  readonly wgsl: string;
  readonly entries: readonly GPUBindGroupEntry[];
  private readonly device: GPUDevice;
  private readonly memory: Optional<Memory>;
  private read: Optional<ReturnType<typeof evaluator>>;
  private readonly storage;
  private readonly cells = new Map<string, Cell>();
  private readonly free: number[];
  private destroyed = false;
  private intensity = 1;
  private normalBias = 0;

  constructor(device: GPUDevice, options: IrradianceOptions) {
    this.device = device;
    this.memory = options.memory;
    this.storage = allocate(device, options);
    this.entries = this.storage.entries;
    this.wgsl = lighting(options.capacity);
    this.free = Array.from({ length: options.capacity }, (_, i) => options.capacity - 1 - i);
  }
  check() {
    if (this.destroyed) throw Error("Irradiance volume was destroyed");
  }
  configure({ intensity = 1, normalBias = 0 }: IrradianceSettings = {}) {
    this.check();
    if (!nonnegative(intensity, 65504) || !nonnegative(normalBias, 1e11))
      throw RangeError("Invalid irradiance settings");
    this.intensity = intensity;
    this.normalBias = normalBias;
    this.sync();
  }
  private sync() {
    const { controls, values } = this.storage;
    values.set([this.cells.size, this.intensity, this.normalBias, 0]);
    let at = 4;
    for (const { min, max, slot, fade } of this.cells.values()) {
      values.set([...min, fade, ...max, slot], at);
      at += 8;
    }
    this.device.queue.writeBuffer(controls, 0, values, 0, at);
  }
  load(id: string, brick: IrradianceBrick, fade = 0) {
    this.check();
    if (!id.trim() || id.length > 128) throw RangeError("Invalid irradiance partition ID");
    if (!nonnegative(fade, 1e11)) throw RangeError("Invalid irradiance fade");
    const slot = this.cells.get(id)?.slot ?? this.free.at(-1);
    if (slot === undefined) throw RangeError("No free irradiance partitions");
    verify(brick);
    const { min, max, pixels, grid } = brick;
    const { texture, size } = this.storage;
    if (grid.some((v, i) => v !== size.grid[i]) || pixels.some((v) => v < 0 || !Number.isFinite(v)))
      throw RangeError("Invalid irradiance brick");
    const [x, y, z] = grid;
    this.device.queue.writeTexture(
      { texture, origin: [0, 0, slot * z] },
      pixels,
      { bytesPerRow: x * 48, rowsPerImage: y },
      [x * 6, y, z],
    );
    if (!this.cells.has(id)) this.free.pop();
    this.cells.set(id, { min: [...min], max: [...max], slot, fade });
    this.sync();
  }
  unload(id: string) {
    this.check();
    const cell = this.cells.get(id);
    if (!cell) return false;
    this.cells.delete(id);
    this.free.push(cell.slot);
    this.sync();
    return true;
  }
  inspect() {
    const { size } = this.storage;
    const cells = Array.from(this.cells, ([id, { min, max, fade }]) => ({ id, min, max, fade }));
    return structuredClone({
      ...size,
      intensity: this.intensity,
      normalBias: this.normalBias,
      residentBytes: cells.length * size.brickBytes,
      cells,
      destroyed: this.destroyed,
    });
  }
  async sample(point: Vec3, normal: Vec3) {
    this.check();
    validatePoint(point, normal);
    this.read ??= evaluator(this.device, this.storage.size.capacity, this.entries, this.memory);
    return this.read(point, normal);
  }
  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.cells.clear();
    this.read = undefined;
    this.storage.destroy();
  }
}
