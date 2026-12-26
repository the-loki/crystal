import type { Optional } from "@crystal/core";
import { pipeline, stride } from "./pipeline.ts";
import type { Mat2D, Point, Rect } from "./scene.ts";

export type Color = readonly [number, number, number, number];

export interface Sprite extends Rect {
  color?: Color;
  opacity?: number;
  layer?: number;
  texture?: GPUTexture;
  mask?: boolean;
  source?: Rect;
  transform?: Mat2D;
  rotation?: number;
  pivot?: Point;
  radius?: number;
  stroke?: Color;
  strokeWidth?: number;
  clip?: Rect;
  material?: GPURenderPipeline;
  data?: Color;
}

const white: Color = [1, 1, 1, 1];
const zero: Color = [0, 0, 0, 0];

const identity: Mat2D = [1, 0, 0, 1, 0, 0];

function pack(data: Float32Array, offset: number, s: Sprite, sx: number, sy: number) {
  const [a, b, c, d, e, f] = s.transform ?? identity;
  const cos = s.rotation ? Math.cos(s.rotation) : 1,
    sin = s.rotation ? Math.sin(s.rotation) : 0;
  const px = s.pivot?.x ?? 0.5,
    py = s.pivot?.y ?? 0.5;
  const x = s.x + s.width * px,
    y = s.y + s.height * py;
  const ax = (a * cos + c * sin) * s.width,
    ay = (b * cos + d * sin) * s.width;
  const bx = (c * cos - a * sin) * s.height,
    by = (d * cos - b * sin) * s.height;
  data[offset] = ax * sx;
  data[offset + 1] = ay * sy;
  data[offset + 2] = bx * sx;
  data[offset + 3] = by * sy;
  data[offset + 4] = (a * x + c * y + e - ax * px - bx * py) * sx - 1;
  data[offset + 5] = (b * x + d * y + f - ay * px - by * py) * sy + 1;
  data[offset + 6] = s.width;
  data[offset + 7] = s.height;
  data.set(s.color ?? white, offset + 8);

  data[offset + 12] = s.source?.x ?? 0;
  data[offset + 13] = s.source?.y ?? 0;
  data[offset + 14] = s.source?.width ?? s.texture?.width ?? 1;
  data[offset + 15] = s.source?.height ?? s.texture?.height ?? 1;
  data.set(s.stroke ?? white, offset + 16);
  data[offset + 20] = s.radius ?? 0;
  data[offset + 21] = s.stroke ? (s.strokeWidth ?? 1) : 0;
  data[offset + 22] = s.opacity ?? 1;
  data[offset + 23] = s.mask ? 1 : 0;
  const clip = s.clip;
  data[offset + 24] = clip ? (clip.x * sx) / 2 : 0;
  data[offset + 25] = clip ? (-clip.y * sy) / 2 : 0;
  data[offset + 26] = clip ? ((clip.x + clip.width) * sx) / 2 : 1;
  data[offset + 27] = clip ? (-(clip.y + clip.height) * sy) / 2 : 1;
  data.set(s.data ?? zero, offset + 28);
}

function ordered(sprites: readonly Sprite[]) {
  for (let i = 1; i < sprites.length; i++) {
    if ((sprites[i].layer ?? 0) < (sprites[i - 1].layer ?? 0))
      return [...sprites].sort((a, b) => (a.layer ?? 0) - (b.layer ?? 0));
  }
  return sprites;
}

export class SpriteBatch {
  #device: GPUDevice;
  #format: GPUTextureFormat;
  #pipeline: GPURenderPipeline;
  #layout: GPUBindGroupLayout;
  #sampler: GPUSampler;
  #white: GPUTexture;
  #groups = new WeakMap<GPUTexture, GPUBindGroup>();
  #buffers: GPUBuffer[] = [];
  #encoder: Optional<GPUCommandEncoder>;
  #nextSlot = 0;
  #data = new Float32Array(0);
  #destroyed = false;

  constructor(device: GPUDevice, format: GPUTextureFormat, filter: GPUFilterMode = "linear") {
    this.#device = device;
    this.#format = format;
    this.#layout = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: {} },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
      ],
    });
    this.#pipeline = pipeline(device, format, this.#layout);
    this.#sampler = device.createSampler({ minFilter: filter, magFilter: filter });
    this.#white = device.createTexture({
      label: "Solid sprite",
      size: [1, 1],
      format: "rgba8unorm",
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });
    device.queue.writeTexture(
      { texture: this.#white },
      new Uint8Array([255, 255, 255, 255]),
      {},
      [1, 1],
    );
  }

  material(shade: string, blend?: GPUBlendState) {
    if (this.#destroyed) throw new Error("Sprite batch was destroyed.");
    return pipeline(this.#device, this.#format, this.#layout, shade, blend);
  }

  #group(texture: GPUTexture) {
    let group = this.#groups.get(texture);
    if (!group) {
      group = this.#device.createBindGroup({
        layout: this.#layout,
        entries: [
          { binding: 0, resource: texture.createView() },
          { binding: 1, resource: this.#sampler },
        ],
      });
      this.#groups.set(texture, group);
    }
    return group;
  }

  #upload(encoder: GPUCommandEncoder, sprites: readonly Sprite[], width: number, height: number) {
    // Encoder passes share a queue submission. Independent slots keep later writes from replacing earlier draws.
    if (this.#encoder !== encoder) {
      this.#encoder = encoder;
      this.#nextSlot = 0;
    }
    const index = this.#nextSlot++;
    const count = sprites.length * stride;
    const bytes = count * 4;
    const limit = this.#device.limits.maxBufferSize;
    if (bytes > limit) throw new RangeError("Sprite batch exceeds maxBufferSize.");
    let buffer = this.#buffers[index];
    if (!buffer || buffer.size < bytes) {
      const capacity = Math.min(limit, Math.max(128 * stride * 4, bytes, (buffer?.size ?? 0) * 2));
      buffer?.destroy();
      buffer = this.#device.createBuffer({
        label: "Sprite instances",
        size: capacity,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
      });
      this.#buffers[index] = buffer;
    }
    if (this.#data.length < count) this.#data = new Float32Array(buffer.size / 4);
    const sx = 2 / width,
      sy = -2 / height;
    for (let i = 0; i < sprites.length; i++) pack(this.#data, i * stride, sprites[i], sx, sy);
    this.#device.queue.writeBuffer(buffer, 0, this.#data, 0, count);
    return buffer;
  }

  render(
    encoder: GPUCommandEncoder,
    target: GPUTextureView,
    width: number,
    height: number,
    sprites: readonly Sprite[],
    options: { clear?: Color } = {},
  ) {
    if (this.#destroyed) throw new Error("Sprite batch was destroyed.");
    if (!(width > 0 && height > 0 && Number.isFinite(width + height)))
      throw new RangeError("Invalid sprite viewport.");
    const list = ordered(sprites);
    const buffer = list.length ? this.#upload(encoder, list, width, height) : undefined;
    const pass = encoder.beginRenderPass({
      label: "2d sprites",
      colorAttachments: [
        {
          view: target,
          loadOp: options.clear ? "clear" : "load",
          storeOp: "store",
          clearValue: options.clear ? [...options.clear] : [0, 0, 0, 0],
        },
      ],
    });
    let drawCalls = 0;
    if (buffer) {
      pass.setVertexBuffer(0, buffer);
      for (let i = 0; i < list.length; ) {
        const { texture, material } = list[i];
        let end = i + 1;
        while (
          end < list.length &&
          list[end].texture === texture &&
          list[end].material === material
        )
          end++;
        pass.setPipeline(material ?? this.#pipeline);
        pass.setBindGroup(0, this.#group(texture ?? this.#white));
        pass.draw(4, end - i, 0, i);
        drawCalls++;
        i = end;
      }
    }
    pass.end();
    return { sprites: list.length, drawCalls };
  }

  destroy() {
    if (this.#destroyed) return;
    this.#destroyed = true;
    this.#white.destroy();
    for (const buffer of this.#buffers) buffer.destroy();
    this.#buffers.length = 0;
    this.#data = new Float32Array(0);
    this.#groups = new WeakMap();
    this.#encoder = undefined;
  }
}
