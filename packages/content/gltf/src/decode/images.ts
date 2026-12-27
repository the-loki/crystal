import { check } from "../check.ts";
import {
  bufferView,
  type Document,
  entry,
  index,
  list,
  MiB,
  object,
  optional,
  type Storage,
} from "./document.ts";

function png(view: DataView) {
  check(
    view.byteLength >= 33 &&
      view.getUint32(0) === 0x89504e47 &&
      view.getUint32(4) === 0x0d0a1a0a &&
      view.getUint32(8) === 13 &&
      view.getUint32(12) === 0x49484452,
    "invalid PNG header",
  );
  let offset = 33;
  while (offset + 12 <= view.byteLength) {
    const type = view.getUint32(offset + 4);
    check(type !== 0x6163544c && type !== 0x49484452, "animated or malformed PNG");
    offset += 12 + view.getUint32(offset);
    check(offset <= view.byteLength, "invalid PNG chunk");
    if (type === 0x49454e44) break;
  }
  return { width: view.getUint32(16), height: view.getUint32(20) };
}
function jpeg(view: DataView) {
  const n = view.byteLength;
  check(n >= 4 && view.getUint16(0) === 0xffd8, "invalid JPEG header");
  let offset = 2;
  while (offset + 4 <= n) {
    check(view.getUint8(offset++) === 255, "invalid JPEG marker");
    while (offset < n && view.getUint8(offset) === 255) offset++;
    check(offset + 3 <= n, "truncated JPEG");
    const marker = view.getUint8(offset++);
    const size = view.getUint16(offset);
    check(size >= 2 && offset + size <= n, "invalid JPEG length");
    if (marker >= 0xc0 && marker <= 0xc2) {
      check(size >= 8, "invalid JPEG frame");
      return { width: view.getUint16(offset + 5), height: view.getUint16(offset + 3) };
    }
    check(marker !== 0xda && marker !== 0xd9, "missing JPEG dimensions");
    offset += size;
  }
  throw Error("GLB: missing JPEG frame");
}

export interface EmbeddedImage {
  bytes: Uint8Array<ArrayBuffer>;
  mimeType: "image/png" | "image/jpeg";
  width: number;
  height: number;
}

export function images(doc: Document, storage: Storage) {
  const sources = list(doc.root.images, "images");
  const loaded = new Map<number, EmbeddedImage>();
  let pixels = 0;
  function get(id: number) {
    const known = loaded.get(id);
    if (known) return known;
    check(loaded.size < 128, "image count limit exceeded");
    const item = object(sources[id], "image");
    const { bytes, v } = bufferView(doc, item.bufferView);
    const mimeType = item.mimeType;
    check(mimeType === "image/png" || mimeType === "image/jpeg", "unsupported image format");
    check(bytes.length <= 16 * MiB && v.byteStride === undefined, "invalid image buffer");
    storage.allocate("embedded image", bytes.length);
    const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
    const size = mimeType === "image/png" ? png(data) : jpeg(data);
    const { width, height } = size;
    pixels += width * height;
    check(
      width > 0 && height > 0 && width <= 4096 && height <= 4096 && pixels <= 32 * MiB,
      "image dimensions exceed limit",
    );
    const image: EmbeddedImage = { bytes: new Uint8Array(bytes), mimeType, width, height };
    loaded.set(id, image);
    return image;
  }
  return (value: unknown) => {
    if (value === undefined) return;
    const info = object(value, "texture info");
    check(optional(info.texCoord, 0) === 0, "only TEXCOORD_0 supported");
    const t = entry(doc.root.textures, info.index, "texture");
    if (t.sampler !== undefined) entry(doc.root.samplers, t.sampler, "texture sampler");
    return get(index(t.source, sources, "image"));
  };
}
