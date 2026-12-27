import { check } from "../check.ts";
import { bufferView, type Document, entry, optional, uint } from "./document.ts";

const types: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const sizes: Record<number, number> = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
type Kind =
  | "POSITION"
  | "NORMAL"
  | "TANGENT"
  | "COLOR_0"
  | "TEXCOORD_0"
  | "indices"
  | "JOINTS_0"
  | "WEIGHTS_0"
  | "inverseBindMatrices"
  | "times"
  | "rotation"
  | "translation"
  | "scale";
const columns: Record<Kind, number> = {
  POSITION: 3,
  NORMAL: 3,
  TANGENT: 4,
  COLOR_0: 3,
  TEXCOORD_0: 2,
  indices: 1,
  JOINTS_0: 4,
  WEIGHTS_0: 4,
  inverseBindMatrices: 16,
  times: 1,
  rotation: 4,
  translation: 3,
  scale: 3,
};

function shape(kind: Kind, type: unknown, component: number, normalized: unknown) {
  const width = types[typeof type === "string" ? type : ""];
  check(width === columns[kind] || (kind === "COLOR_0" && width === 4), `invalid ${kind} shape`);
  const attribute = kind === "COLOR_0" || kind === "TEXCOORD_0" || kind === "WEIGHTS_0";
  const small = component === 5121 || component === 5123;
  const packedRotation = kind === "rotation" && (small || component === 5120 || component === 5122);
  if (kind === "JOINTS_0") check(small && normalized === false, "invalid joint format");
  else if (kind === "indices")
    check((small || component === 5125) && normalized === false, "invalid index format");
  else
    check(
      (((attribute && small) || packedRotation) && normalized === true) ||
        (component === 5126 && normalized === false),
      `invalid ${kind} format`,
    );
  return width;
}

function read(data: DataView, component: number, offset: number) {
  switch (component) {
    case 5120:
      return data.getInt8(offset);
    case 5122:
      return data.getInt16(offset, true);
    case 5121:
      return data.getUint8(offset);
    case 5123:
      return data.getUint16(offset, true);
    case 5125:
      return data.getUint32(offset, true);
    default:
      return data.getFloat32(offset, true);
  }
}

export function accessor(doc: Document, id: unknown, kind: Kind) {
  const a = entry(doc.root.accessors, id, "accessor");
  check(a.sparse === undefined, "sparse accessor not supported");
  const { v, bytes, length, start } = bufferView(doc, a.bufferView);
  const normalized = optional(a.normalized, false);
  const component = uint(a.componentType, "component type");
  const width = shape(kind, a.type, component, normalized);
  const size = sizes[component];
  const offset = uint(optional(a.byteOffset, 0), "accessor offset");
  const count = uint(a.count, "accessor count", 4_000_000);
  const stride = uint(optional(v.byteStride, width * size), "stride", 252);
  const vertex = kind === kind.toUpperCase();
  check(
    offset % size === 0 && (start + offset) % size === 0 && stride >= size * width,
    "invalid component alignment",
  );
  if (vertex) check(offset % 4 === 0 && stride % 4 === 0, "invalid vertex alignment");
  else check(v.byteStride === undefined, "stride only applies to vertex attributes");
  check(
    count > 0 && offset + (count - 1) * stride + size * width <= length,
    "accessor exceeds bufferView",
  );
  const data = new DataView(bytes.buffer, bytes.byteOffset, length);
  const signed = component === 5120 || component === 5122;
  const max = 2 ** (8 * size - Number(signed)) - 1;
  return {
    count,
    width,
    quantization: normalized ? 1 / max : 0,
    get(row: number, col = 0) {
      const v = read(data, component, offset + stride * row + size * col);
      check(Number.isFinite(v), "non-finite accessor value");
      if (kind === "indices") check(v !== max, "reserved index");
      return normalized ? Math.max(v / max, -1) : v;
    },
  };
}
