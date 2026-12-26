export type Entry = Record<string, unknown>;

export function pack(doc: Entry, bin: Uint8Array) {
  const text = new TextEncoder().encode(JSON.stringify(doc));
  const json = (text.length + 3) & ~3;
  const size = (bin.length + 3) & ~3;
  const bytes = new Uint8Array(28 + json + size);
  const data = new DataView(bytes.buffer);
  [0x46546c67, 2, bytes.length, json, 0x4e4f534a].forEach((word, i) => {
    data.setUint32(4 * i, word, true);
  });
  bytes.fill(32, 20, 20 + json);
  bytes.set(text, 20);
  data.setUint32(20 + json, size, true);
  data.setUint32(24 + json, 0x004e4942, true);
  bytes.set(bin, 28 + json);
  return bytes;
}

export function fixture(image?: Uint8Array, mimeType = "image/png") {
  const bytes = new Uint8Array(132 + (image?.length ?? 0));
  const data = new DataView(bytes.buffer);
  const triangle = [
    [-0.68, -0.68],
    [0.68, -0.68],
    [0, 0.68],
  ];
  for (const [i, [x, y]] of triangle.entries()) {
    const base = 28 * i;
    for (const [j, value] of [x, y, 0, 0, 0, 1].entries())
      data.setFloat32(base + 4 * j, value, true);
    bytes.set([64, 192, 255, 255], base + 24);
  }
  bytes.set([0, 1, 2], 84);
  bytes.set([0, 0, 0, 0, 255, 0, 0, 0, 127, 255], 88);
  for (const [i, v] of [0, 1, 0, 0, 0, 0.8, 0, 0].entries()) data.setFloat32(100 + i * 4, v, true);
  const views: Entry[] = [
    { buffer: 0, byteLength: 84, byteStride: 28 },
    { buffer: 0, byteOffset: 84, byteLength: 3 },
    { buffer: 0, byteOffset: 88, byteLength: 10, byteStride: 4 },
    { buffer: 0, byteOffset: 100, byteLength: 8 },
    { buffer: 0, byteOffset: 108, byteLength: 24 },
  ];
  const accessors: Entry[] = [
    {
      bufferView: 0,
      type: "VEC3",
      componentType: 5126,
      count: 3,
      min: [-0.68, -0.68, 0],
      max: [0.68, 0.68, 0],
    },
    { bufferView: 0, byteOffset: 12, type: "VEC3", componentType: 5126, count: 3 },
    {
      bufferView: 0,
      byteOffset: 24,
      type: "VEC4",
      componentType: 5121,
      count: 3,
      normalized: true,
    },
    { bufferView: 1, type: "SCALAR", componentType: 5121, count: 3 },
    { bufferView: 2, type: "VEC2", componentType: 5121, count: 3, normalized: true },
    { bufferView: 3, type: "SCALAR", componentType: 5126, count: 2, min: [0], max: [1] },
    { bufferView: 4, type: "VEC3", componentType: 5126, count: 2 },
  ];
  const pbr: Entry = {
    baseColorFactor: [1, 0.75, 0.5, 1],
    roughnessFactor: 0.6,
    metallicFactor: 0.1,
  };
  const attrs: Entry = { POSITION: 0, NORMAL: 1, COLOR_0: 2, TEXCOORD_0: 4 };
  const primitives: Entry[] = [{ attributes: attrs, indices: 3, material: 0 }];
  const nodes: Entry[] = [
    { translation: [0.25, 0, 0], children: [1] },
    { mesh: 0, scale: [0.5, 0.5, 1] },
    { mesh: 0, matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -0.5, 0, 0, 1] },
  ];
  const doc: Entry = {
    asset: { version: "2.0" },
    scene: 0,
    scenes: [{ nodes: [0, 2] }],
    nodes,
    meshes: [{ primitives }],
    materials: [{ pbrMetallicRoughness: pbr }],
    buffers: [{ byteLength: bytes.length }],
    bufferViews: views,
    accessors,
  };
  if (image) {
    bytes.set(image, 132);
    views.push({ buffer: 0, byteOffset: 132, byteLength: image.length });
    doc.images = [{ bufferView: 5, mimeType }];
    doc.textures = [{ source: 0 }];
    pbr.baseColorTexture = { index: 0 };
  }
  return {
    doc,
    bytes,
    views,
    accessors,
    attrs,
    primitives,
    nodes,
    pbr,
    build: () => pack(doc, bytes),
  };
}
