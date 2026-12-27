import type { Optional } from "@crystal/core";
import type { Memory } from "@crystal/resources";
import { Allocation } from "../allocation.ts";
import type { Material, MaterialOptions } from "../types.ts";

function settings(options: MaterialOptions) {
  const {
    variant = 0,
    normalScale = 1,
    occlusionStrength = 1,
    opacity = 1,
    coat = 0,
    coatRoughness = 0.1,
    alphaCutoff,
    emission = options.emissiveMap ? [1, 1, 1] : [0, 0, 0],
  } = options;
  const factors = [
    ...emission,
    normalScale,
    occlusionStrength,
    opacity,
    coat,
    coatRoughness,
    alphaCutoff ?? 0,
  ];
  if (
    !Number.isInteger(variant) ||
    variant < 0 ||
    variant > 65535 ||
    emission.length !== 3 ||
    factors.some((n) => !Number.isFinite(n) || !Number.isFinite(Math.fround(n))) ||
    Math.min(...emission, coat, coatRoughness, opacity, occlusionStrength, alphaCutoff ?? 0) < 0 ||
    Math.max(coat, coatRoughness, opacity, occlusionStrength) > 1
  )
    throw RangeError("Invalid PBR material factors");
  // The four low bits flag textures. The upper bits select a trusted material branch.
  const flags =
    variant * 16 +
    (options.ormMap ? 1 : 0) +
    (options.occlusionMap ? 2 : 0) +
    (options.emissiveMap ? 4 : 0) +
    (options.maskMap ? 8 : 0);
  return [
    ...emission,
    alphaCutoff ?? (options.maskMap ? 0.5 : -1),
    options.normalMap ? normalScale : 0,
    occlusionStrength,
    opacity,
    flags,
    coat,
    coatRoughness,
    0,
    0,
  ];
}

export class MappedMaterial implements Material {
  readonly masked: boolean;
  private revision = 0;
  private readonly device: GPUDevice;
  private readonly allocation: Allocation;
  private owner: Optional<Set<MappedMaterial>>;
  private data: Optional<MaterialOptions & { controls: GPUBuffer }>;

  constructor(
    device: GPUDevice,
    options: MaterialOptions,
    owner: Set<MappedMaterial>,
    memory?: Memory,
  ) {
    const values = settings(options);
    this.device = device;
    this.masked = values[3] >= 0;
    const size = values.length * Float32Array.BYTES_PER_ELEMENT;
    this.allocation = new Allocation(device, memory, "PBR material constants", { vram: size });
    try {
      const controls = this.allocation.buffer({
        size,
        usage: GPUBufferUsage.UNIFORM,
        mappedAtCreation: true,
      });
      new Float32Array(controls.getMappedRange()).set(values);
      controls.unmap();
      this.data = { ...options, controls };
      this.owner = owner;
      owner.add(this);
    } catch (error) {
      this.allocation.destroy();
      throw error;
    }
  }
  get maskRevision() {
    return this.revision;
  }
  invalidateMask() {
    if (!this.data) throw Error("Destroyed material");
    this.revision++;
  }
  get bindings() {
    if (!this.data) throw Error("Destroyed material");
    return this.data;
  }
  usableOn(device: GPUDevice) {
    return this.device === device && this.owner?.has(this);
  }
  destroy() {
    if (!this.owner?.delete(this)) return;
    this.owner = undefined;
    this.data = undefined;
    this.allocation.destroy();
  }
}
