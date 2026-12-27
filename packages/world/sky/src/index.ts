import type { Optional } from "@crystal/core";
import { onFrameAbort } from "@crystal/gpu";
import type { Sky } from "@crystal/renderer";
import type { Memory } from "@crystal/resources";
import { skyShader } from "./atmosphere/air.ts";
import { cloudPrograms, diffusePrograms, diffuseTable, images, volume } from "./gpu.ts";
import { sample } from "./readback.ts";
import { environment, pack, parameterBytes, type SkyOptions } from "./settings.ts";

export type { EclipseTransit } from "./atmosphere/eclipse.ts";
export { type CloudOptions, daylight, night, type SkyOptions, sunset } from "./settings.ts";

/** A linear HDR texture covering the upper hemisphere, sampled from zenith to horizon.
 * The caller owns the view. A dynamic source returns a new revision after each write.
 */
export interface SkyLayer {
  readonly view: GPUTextureView;
  update?(encoder: GPUCommandEncoder, state: SkyOptions): number;
}

export interface AtmosphereOptions {
  layer?: SkyLayer;
  width?: number;
  height?: number;
  noiseSize?: number;
  memory?: Memory;
}

function dimension(n: number, limit: number) {
  if (!Number.isInteger(n) || n < 1 || n > limit) throw RangeError("Invalid sky dimensions");
}

export class Atmosphere implements Sky {
  readonly wgsl = skyShader;
  readonly entries: readonly GPUBindGroupEntry[];
  private readonly device: GPUDevice;
  private readonly memory: Optional<Memory>;
  private readonly data: Float32Array<ArrayBuffer>;
  private readonly staged: Float32Array<ArrayBuffer>;
  private readonly images: ReturnType<typeof images>;
  private readonly noiseSize: number;
  private diffusion: Optional<ReturnType<typeof diffusePrograms>>;
  private diffuse: Optional<ReturnType<typeof diffuseTable>>;
  private diffuseUpdates = 0;
  private weather: Optional<ReturnType<typeof cloudPrograms>>;
  private volume: Optional<ReturnType<typeof volume>>;
  private lighting: Optional<ReturnType<typeof environment>>;
  private destroyed = false;
  private valid = false;
  private updates = 0;
  private atmosphereUpdates = 0;
  private noiseBuilds = 0;
  private metersPerUnit = 1;
  private observer: readonly [number, number] = [0, 0];
  private readonly layer: Optional<SkyLayer>;
  private revision = 0;
  private readonly recorded = new WeakSet<GPUCommandEncoder>();

  constructor(device: GPUDevice, options: AtmosphereOptions = {}) {
    const { width = 1024, height = Math.ceil(width / 2), noiseSize = 96, memory } = options;
    dimension(width, device.limits.maxTextureDimension2D);
    dimension(height, device.limits.maxTextureDimension2D);
    dimension(noiseSize, Math.min(device.limits.maxTextureDimension3D, 256));
    this.noiseSize = noiseSize;
    this.device = device;
    this.memory = memory;
    this.layer = options.layer;
    this.images = images(device, memory, width, height, this.layer?.view);
    this.entries = this.images.entries;
    this.data = new Float32Array(parameterBytes / 4);
    this.staged = new Float32Array(parameterBytes / 4);
  }

  check() {
    if (this.destroyed) throw Error("Atmosphere was destroyed");
    if (!this.valid) throw Error("Update the atmosphere before drawing or sampling");
  }
  readonly invalidate = () => {
    this.valid = false;
    if (this.volume) this.volume.ready = false;
  };

  private prepare(encoder: GPUCommandEncoder) {
    const clouds = this.staged[34] > 0 || this.staged[51] > 0;
    const diffuse = this.staged[56] > 0;
    const { device, memory, images } = this;
    let table = this.diffuse;
    if (diffuse && !table) {
      this.diffusion ??= diffusePrograms(device);
      table = diffuseTable(device, memory, images, this.diffusion);
    }
    try {
      if (clouds && !this.volume) {
        this.weather ??= cloudPrograms(device, !!this.layer);
        this.volume = volume(device, memory, this.noiseSize, images, this.weather);
      }
    } catch (error) {
      if (table !== this.diffuse) table?.destroy();
      throw error;
    }
    if (!clouds) {
      this.volume?.destroy();
      this.volume = undefined;
    }
    if (!diffuse) {
      table?.destroy();
      table = undefined;
    }
    if (
      table &&
      (!this.valid ||
        !this.diffuse ||
        this.changed(8, 11) ||
        this.changed(16, 19) ||
        this.changed(57, 59))
    ) {
      table.generate(encoder);
      this.diffuseUpdates++;
    }
    this.diffuse = table;
    if (this.volume && !this.volume.ready) {
      this.volume.generate(encoder);
      this.volume.ready = true;
      this.noiseBuilds++;
    }
  }

  private changed(start: number, end: number) {
    for (let i = start; i < end; i++) if (this.staged[i] !== this.data[i]) return true;
    return false;
  }

  get hasLayer() {
    return !!this.layer;
  }

  update(encoder: GPUCommandEncoder, options: SkyOptions = {}) {
    if (this.destroyed) throw Error("Atmosphere was destroyed");
    const scatter = pack(this.staged, options, this.valid ? this.data : undefined);
    const enabled = this.staged[71] > 0;
    if (enabled && !this.layer) throw RangeError("Missing upper-sky texture");
    const revision = enabled ? (this.layer?.update?.(encoder, options) ?? 0) : 0;
    if (!Number.isSafeInteger(revision)) throw RangeError("Invalid upper-sky revision");
    const observer = [options.position?.[0] ?? 0, options.position?.[2] ?? 0] as const;
    // Ground and clouds affect the probe independently from the scattering table.
    const panorama =
      scatter ||
      this.revision !== revision ||
      this.changed(16, 19) ||
      this.changed(32, 44) ||
      this.changed(49, 52) ||
      this.changed(59, 60) ||
      this.changed(63, this.data.length);
    if (!panorama && !this.changed(23, 32)) {
      this.observer = observer;
      this.metersPerUnit = options.metersPerUnit ?? 1;
      this.recorded.add(encoder);
      return;
    }
    if (this.recorded.has(encoder))
      throw Error("A shared panorama must use one atmosphere per submission");
    this.prepare(encoder);
    this.observer = observer;
    this.metersPerUnit = options.metersPerUnit ?? 1;
    this.recorded.add(encoder);
    onFrameAbort(encoder, this.invalidate);
    this.device.queue.writeBuffer(this.images.params, 0, this.staged);
    if (scatter) {
      if (this.diffuse) this.diffuse.scatter(encoder);
      else this.images.scatter(encoder, this.staged[57] > 0);
      this.atmosphereUpdates++;
      this.lighting = undefined;
    }
    if (panorama) {
      if (this.volume) this.volume.draw(encoder, this.staged[56] > 0 || this.staged[59] > 0);
      else this.images.clear(encoder);
      this.updates++;
    }
    this.revision = revision;
    this.data.set(this.staged);
    this.valid = true;
  }

  cloudInputs() {
    this.check();
    if (this.volume)
      return {
        entries: this.volume.entries,
        layer: this.layer?.view,
        metersPerUnit: this.metersPerUnit,
        observer: this.observer,
        coverage: this.data[34],
        base: this.data[32],
        thickness: this.data[33],
        revision: this.updates,
      };
  }

  texture() {
    this.check();
    return this.images.output;
  }

  environment() {
    this.check();
    this.lighting ??= environment(this.data);
    return this.lighting;
  }

  inspect() {
    const { width, height } = this.images.output;
    return {
      valid: this.valid,
      destroyed: this.destroyed,
      width,
      height,
      updates: this.updates,
      atmosphereUpdates: this.atmosphereUpdates,
      noiseBuilds: this.noiseBuilds,
      hasLayer: this.hasLayer,
      ...(this.layer && { upper: this.data[71], layerRevision: this.revision }),
      multipleScattering: this.data[56],
      dustOpticalDepth: this.data[57],
      dustHeight: Math.round(this.data[58] * 1e6) / 1000,
      diffuseBytes: this.diffuse?.bytes ?? 0,
      diffuseUpdates: this.diffuseUpdates,
      cloudBytes: this.volume?.bytes ?? 0,
      airBytes: this.destroyed ? 0 : this.images.airBytes,
      panoramaBytes: this.destroyed ? 0 : this.images.panoramaBytes,
      parameterBytes: this.destroyed ? 0 : parameterBytes,
      horizon: this.data[48] ? "planet" : "local",
      obscuration: this.data[55],
      distance: this.data[49] * 1000,
      convection: this.data[50],
      storm: this.data[59],
      ...(this.data[67] && this.valid
        ? {
            flash: {
              relativeMeters: Array.from(this.data.subarray(64, 67), (v) => v * 1000),
              radius: Math.round(1e6 / this.data[67]) / 1e3,
              color: Array.from(this.data.subarray(68, 71)),
            },
          }
        : {}),
      cirrus: this.data[51],
      coverage: this.data[34],
      steps: this.data[43],
      clouds: Boolean(this.volume),
      ...(this.valid ? { environment: this.environment() } : {}),
    };
  }

  async readPixel(x: number, y: number) {
    const { data } = await sample(this.device, this.memory, this.texture(), x, y, 1, 1);
    return { x, y, color: [data[0], data[1], data[2]] as const, transmittance: data[3] };
  }

  readPixels() {
    return sample(this.device, this.memory, this.texture());
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.valid = false;
    this.volume?.destroy();
    this.volume = undefined;
    this.diffuse?.destroy();
    this.diffuse = undefined;
    this.images.destroy();
  }
}
