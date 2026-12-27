import type { Color, Rect, Sprite } from "@crystal/2d";
import type { Optional } from "@crystal/core";
import type { Memory, Reservation } from "@crystal/resources";

export interface TextStyle {
  font?: string;
  size?: number;
  weight?: number | string;
  italic?: boolean;
  letterSpacing?: number;
  maxWidth?: number;
  color?: Color;
  align?: "left" | "center" | "right";
}

export function digits(
  atlas: TextAtlas,
  value: number | string,
  x: number,
  y: number,
  style: Omit<TextStyle, "maxWidth"> & { cell?: number } = {},
): Sprite[] {
  const text = String(value);
  if (!/^[0-9+.:,\- ]+$/.test(text))
    throw RangeError("Expected decimal digits or clock punctuation");
  const glyph = { ...style, align: "center" as const, letterSpacing: 0 };
  const cell = style.cell ?? atlas.label("0", 0, 0, glyph).width;
  const gap = style.letterSpacing ?? 0;
  if (!(cell > 0 && Number.isFinite(cell + gap))) throw RangeError("Invalid digit spacing");
  const width = (char: string) => (".:,".includes(char) ? cell * 0.5 : cell);
  let span = -gap;
  for (const ch of text) span += width(ch) + gap;
  let left = x - (style.align === "right" ? span : style.align === "center" ? span / 2 : 0);
  const output: Sprite[] = [];
  for (const ch of text) {
    const advance = width(ch);
    if (ch !== " ") output.push(atlas.label(ch, left + advance / 2, y, glyph));
    left += advance + gap;
  }
  return output;
}

class AtlasFull extends RangeError {}

export class TextAtlas {
  #ram: Optional<Reservation>;
  #vram: Optional<Reservation>;
  #device: GPUDevice;
  #canvas: OffscreenCanvas;
  #ctx: OffscreenCanvasRenderingContext2D;
  #texture: GPUTexture;
  #density: number;
  #cache = new Map<string, Rect>();
  #x = 0;
  #y = 0;
  #row = 0;
  #destroyed = false;

  constructor(device: GPUDevice, size = 1024, density = 2, memory?: Memory) {
    if (
      !Number.isSafeInteger(size) ||
      size <= 0 ||
      size > device.limits.maxTextureDimension2D ||
      !Number.isFinite(density) ||
      density <= 0
    )
      throw new RangeError("Invalid text atlas dimensions.");
    this.#device = device;
    this.#density = density;
    const bytes = size * size * 4;
    this.#ram = memory?.reserve("Text atlas canvas", { ram: bytes });
    try {
      this.#vram = memory?.reserve("Text atlas", { vram: bytes });
      this.#canvas = new OffscreenCanvas(size, size);
      // Keep glyphs readable across repeated subregion uploads to WebGPU.
      const context = this.#canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw new Error("Offscreen text rasterization is unavailable.");
      this.#ctx = context;
      this.#texture = device.createTexture({
        label: "Text atlas",
        size: [size, size],
        format: "rgba8unorm",
        usage:
          GPUTextureUsage.TEXTURE_BINDING |
          GPUTextureUsage.COPY_DST |
          GPUTextureUsage.RENDER_ATTACHMENT,
      });
    } catch (error) {
      this.#ram?.release();
      this.#vram?.release();
      throw error;
    }
  }

  get entries() {
    return this.#cache.size;
  }

  #reserve(width: number, height: number): Rect {
    const size = this.#canvas.width;
    const wrap = this.#x + width > size;
    const x = wrap ? 0 : this.#x;
    const y = wrap ? this.#y + this.#row : this.#y;
    if (width > size || y + height > size)
      throw new AtlasFull(
        "Text atlas is full. Clear it between frames or allocate a larger atlas.",
      );
    this.#row = Math.max(wrap ? 0 : this.#row, height);
    this.#x = x + width;
    this.#y = y;
    return { x, y, width, height };
  }

  #region(text: string, style: TextStyle) {
    const size = (style.size ?? 16) * this.#density;
    const spacing = (style.letterSpacing ?? 0) * this.#density;
    if (!(size > 0 && Number.isFinite(size + spacing))) throw new RangeError("Invalid text style.");
    const font = `${style.italic ? "italic" : "normal"} ${style.weight ?? 400} ${size}px ${style.font ?? "sans-serif"}`;
    const key = JSON.stringify([font, spacing, text]);
    const cached = this.#cache.get(key);
    if (cached) return cached;
    const ctx = this.#ctx;
    ctx.font = font;
    ctx.letterSpacing = `${spacing}px`;
    const metrics = ctx.measureText(text);
    const left = Math.ceil(Math.max(0, metrics.actualBoundingBoxLeft));
    const right = Math.ceil(Math.max(metrics.width, metrics.actualBoundingBoxRight));
    const up = Math.ceil(Math.max(metrics.fontBoundingBoxAscent, metrics.actualBoundingBoxAscent));
    const down = Math.ceil(
      Math.max(metrics.fontBoundingBoxDescent, metrics.actualBoundingBoxDescent),
    );
    const region = this.#reserve(left + right + 2, up + down + 2);
    const { x, y, width, height } = region;
    ctx.fillStyle = "#fff";
    ctx.fillText(text, x + left + 1, y + up + 1);
    this.#device.queue.copyExternalImageToTexture(
      { source: this.#canvas, origin: { x, y } },
      { texture: this.#texture, origin: { x, y } },
      [width, height],
    );
    this.#cache.set(key, region);
    return region;
  }

  label(text: string, x: number, y: number, style: TextStyle = {}): Sprite {
    if (this.#destroyed) throw new Error("Text atlas was destroyed.");
    if (style.maxWidth !== undefined && !(style.maxWidth > 0 && Number.isFinite(style.maxWidth)))
      throw RangeError("Invalid text width");
    const source = this.#region(text, style);
    const natural = source.width / this.#density;
    const width = Math.min(natural, style.maxWidth ?? natural),
      height = (source.height / this.#density) * (width / natural);
    const offset = style.align === "right" ? width : style.align === "center" ? width / 2 : 0;
    return {
      x: x - offset,
      y,
      width,
      height,
      texture: this.#texture,
      mask: true,
      source: { ...source },
      color: style.color ?? [1, 1, 1, 1],
    };
  }

  /** Build all labels for one frame. The synchronous builder may run twice before submission. */
  compose<T>(build: () => T): T {
    if (this.#cache.size === 0) return build();
    try {
      return build();
    } catch (error) {
      if (!(error instanceof AtlasFull)) throw error;
      this.clear();
      return build();
    }
  }

  clear() {
    this.#x = this.#y = this.#row = 0;
    this.#ctx.clearRect(0, 0, this.#canvas.width, this.#canvas.height);
    this.#cache.clear();
  }

  destroy() {
    if (this.#destroyed) return;
    this.#cache.clear();
    this.#texture.destroy();
    this.#canvas.width = this.#canvas.height = 0;
    this.#ram?.release();
    this.#vram?.release(this.#device.queue.onSubmittedWorkDone());
    this.#destroyed = true;
  }
}
