import { type Entry, fixture, pack } from "./fixture.ts";

function clip(
  name: string,
  node: number,
  path: string,
  input: number,
  output: number,
  interpolation = "LINEAR",
) {
  return {
    name,
    samplers: [{ input, output, interpolation }],
    channels: [{ sampler: 0, target: { node, path } }],
  };
}

export function rig(image?: Uint8Array) {
  const f = fixture(image);
  const pad = new Uint8Array(-f.bytes.length & 3);
  const chunks: Uint8Array[] = [f.bytes, pad];
  let length = f.bytes.length + pad.length;
  function field(
    type: string,
    size: number,
    source: Float32Array | Uint8Array,
    normalized = false,
  ) {
    const bufferView =
      f.views.push({ buffer: 0, byteOffset: length, byteLength: source.byteLength }) - 1;
    chunks.push(new Uint8Array(source.buffer, source.byteOffset, source.byteLength));
    length += source.byteLength;
    const item: Entry = {
      type,
      bufferView,
      componentType: source instanceof Float32Array ? 5126 : 5121,
      count: source.length / size,
      normalized,
    };
    if (type === "SCALAR") Object.assign(item, { min: [0], max: [2] });
    return f.accessors.push(item) - 1;
  }
  const joints = new Uint8Array([0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0]);
  const weights = new Uint8Array([255, 0, 0, 0, 255, 0, 0, 0, 127, 128, 0, 0]);
  const bind = new Float32Array([
    1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -0.25, 0, 0,
    1,
  ]);
  const q = Math.SQRT1_2;
  f.attrs.JOINTS_0 = field("VEC4", 4, joints);
  f.attrs.WEIGHTS_0 = field("VEC4", 4, weights, true);
  f.attrs.TANGENT = field("VEC4", 4, new Float32Array([1, 0, 0, -1, 1, 0, 0, -1, 1, 0, 0, -1]));
  const skin: Entry = {
    name: "Arm",
    skeleton: 0,
    joints: [0, 1],
    inverseBindMatrices: field("MAT4", 16, bind),
  };
  const turns = field("VEC4", 4, new Float32Array([0, 0, 0, 1, 0, 0, q, q]));
  const times = field("SCALAR", 1, new Float32Array([0, 2]));
  const cubic = field(
    "VEC3",
    3,
    new Float32Array([0, 0, 0, 1, 1, 1, 2, 0, 0, -1, 0, 0, 1, 1, 1, 0, 0, 0]),
  );
  const clips = [
    clip("slide", 0, "translation", 5, 6),
    clip("bend", 1, "rotation", 5, turns),
    clip("stretch", 1, "scale", times, cubic, "CUBICSPLINE"),
  ];
  f.nodes[0] = { name: "Hip", children: [1] };
  f.nodes[1] = { name: "Elbow", translation: [0.25, 0, 0] };
  f.nodes[2] = { mesh: 0, skin: 0, translation: [12, 0, 0] };
  Object.assign(f.doc, { skins: [skin], animations: clips });
  function build() {
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    f.doc.buffers = [{ byteLength: length }];
    return pack(f.doc, bytes);
  }
  return { ...f, field, joints, weights, skin, clips, bind, build };
}
