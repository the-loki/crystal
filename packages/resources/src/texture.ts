export interface TextureSize {
  width: number;
  height: number;
  format: GPUTextureFormat;
  dimension?: GPUTextureDimension;
  sampleCount?: number;
  mipLevelCount?: number;
  depthOrArrayLayers?: number;
}

function block(format: GPUTextureFormat): [number, number, number] {
  const astc = /^astc-(\d+)x(\d+)-/.exec(format);
  if (astc) return [Number(astc[1]), Number(astc[2]), 16];
  if (/^(bc|etc2-|eac-)/.test(format)) {
    const short = /^(bc[14]-|etc2-rgb8|eac-r11)/.test(format);
    return [4, 4, short ? 8 : 16];
  }
  if (/^(r8|stencil8)/.test(format)) return [1, 1, 1];
  if (/^(r16|rg8|depth16)/.test(format)) return [1, 1, 2];
  if (/^(rg32|rgba16|depth32float-stencil8)/.test(format)) return [1, 1, 8];
  if (format.startsWith("rgba32")) return [1, 1, 16];
  if (/^(r32|rg16|rgba8|bgra8|rgb9|rgb10|rg11|depth24|depth32)/.test(format)) return [1, 1, 4];
  throw RangeError("Unknown texture format");
}

export function textureBytes({
  width,
  height,
  format,
  dimension = "2d",
  mipLevelCount = 1,
  sampleCount = 1,
  depthOrArrayLayers: layers = 1,
}: TextureSize) {
  const extents = [width, height, layers, sampleCount, mipLevelCount];
  if (!extents.every((n) => Number.isSafeInteger(n) && n >= 1))
    throw RangeError("Invalid texture extent");
  const max = Math.max(width, height, dimension === "3d" ? layers : 1);
  if (mipLevelCount > Math.floor(Math.log2(max)) + 1) throw RangeError("Too many mip levels");
  const [w, h, bytes] = block(format);
  let total = 0;
  const next = (n: number) => Math.max(1, Math.floor(n / 2));
  for (let level = 0; level < mipLevelCount; level++) {
    total += Math.ceil(width / w) * Math.ceil(height / h) * layers * bytes * sampleCount;
    width = next(width);
    height = next(height);
    if (dimension === "3d") layers = next(layers);
  }
  if (!Number.isSafeInteger(total)) throw RangeError("Texture size overflow");
  return total;
}
