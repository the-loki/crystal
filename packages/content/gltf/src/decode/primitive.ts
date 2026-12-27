import type { Optional } from "@crystal/core";
import type { MeshData } from "@crystal/renderer";
import { check } from "../check.ts";
import { accessor } from "./accessor.ts";
import {
  type Document,
  object,
  optional,
  type RecordData,
  type Storage,
  uint,
} from "./document.ts";
import { influences, type Rig } from "./skin.ts";

function flat(vertices: Float32Array, i: number) {
  const x = vertices[i + 12] - vertices[i],
    y = vertices[i + 13] - vertices[i + 1],
    z = vertices[i + 14] - vertices[i + 2];
  const a = vertices[i + 24] - vertices[i],
    b = vertices[i + 25] - vertices[i + 1],
    c = vertices[i + 26] - vertices[i + 2];
  const nx = y * c - z * b,
    ny = z * a - x * c,
    nz = x * b - y * a;
  const d = Math.hypot(nx, ny, nz);
  for (let at = i; at < i + 36; at += 12) {
    vertices[at + 3] = d ? nx / d : 0;
    vertices[at + 4] = d ? ny / d : 0;
    vertices[at + 5] = d ? nz / d : 1;
  }
}

function attributes(doc: Document, p: RecordData) {
  const attrs = object(p.attributes, "attributes");
  const pos = accessor(doc, attrs.POSITION, "POSITION");
  function channel(kind: "NORMAL" | "COLOR_0" | "TEXCOORD_0" | "TANGENT") {
    if (attrs[kind] === undefined) return;
    const field = accessor(doc, attrs[kind], kind);
    check(field.count === pos.count, "attribute counts differ");
    return field;
  }
  return {
    pos,
    normal: channel("NORMAL"),
    color: channel("COLOR_0"),
    uv: channel("TEXCOORD_0"),
    tangent: channel("TANGENT"),
  };
}

function geometry(doc: Document, p: RecordData, storage: Storage, rig: Optional<Rig>) {
  const { pos, normal, color, uv, tangent } = attributes(doc, p);
  const refs = p.indices === undefined ? undefined : accessor(doc, p.indices, "indices");
  const n = refs?.count ?? pos.count;
  check(n % 3 === 0, "incomplete triangle");
  const count = normal ? pos.count : n;
  storage.allocate("mesh staging", count * 48 + n * 4);
  const skin = rig
    ? influences(doc, object(p.attributes, "attributes"), pos.count, count, rig, storage)
    : undefined;
  const vertices = new Float32Array(count * 12);
  const indices = new Uint32Array(n);
  const result: MeshData = { vertices, indices };
  if (tangent && normal) {
    storage.allocate("tangents", count * 16);
    result.tangents = new Float32Array(4 * count);
  }
  for (let i = 0; i < n; i++) {
    const ref = refs?.get(i) ?? i;
    check(ref < pos.count, "index outside vertex array");
    indices[i] = ref;
  }
  for (let i = 0; i < count; i++) {
    const src = normal ? i : indices[i];
    skin?.copy(src, i);
    const base = i * 12;
    for (let j = 0; j < 3; j++) {
      vertices[base + j] = pos.get(src, j);
      if (normal) vertices[base + 3 + j] = normal.get(src, j);
      vertices[base + 8 + j] = color?.get(src, j) ?? 1;
    }
    vertices[base + 6] = uv?.get(src, 0) ?? 0;
    vertices[base + 7] = uv?.get(src, 1) ?? 0;
    vertices[base + 11] = 1;
    if (tangent && result.tangents) {
      for (let j = 0; j < 4; j++) result.tangents[4 * i + j] = tangent.get(src, j);
      check(Math.abs(result.tangents[4 * i + 3]) === 1, "invalid tangent handedness");
    }
    if (color?.width === 4) {
      const alpha = color.get(src, 3);
      check(alpha >= 0 && alpha <= 1, "invalid vertex alpha");
      if (alpha !== 1 && !result.vertexAlpha) {
        storage.allocate("vertex alpha", count * 4);
        result.vertexAlpha = new Float32Array(count).fill(1);
      }
      if (result.vertexAlpha) result.vertexAlpha[i] = alpha;
    }
    if (!normal) {
      indices[i] = i;
      if (i % 3 === 2) flat(vertices, base - 24);
    }
  }
  return { mesh: result, skin: skin?.data };
}

export function meshCache(doc: Document, storage: Storage, retained: Storage) {
  const cache = new Map<string, ReturnType<typeof geometry>>();
  return (p: RecordData, rig: Optional<Rig>) => {
    check(optional(p.mode, 4) === 4, "only TRIANGLES supported");
    check(p.targets === undefined, "morph targets not supported");
    const a = object(p.attributes, "attributes");
    if (rig)
      check(
        !Object.keys(a).some(
          (key) => /^(?:JOINTS|WEIGHTS)_/.test(key) && key !== "JOINTS_0" && key !== "WEIGHTS_0",
        ),
        "only four joint influences supported",
      );
    const key = [
      a.POSITION,
      a.NORMAL,
      a.TANGENT,
      a.COLOR_0,
      a.TEXCOORD_0,
      p.indices,
      rig?.index,
      rig && a.JOINTS_0,
      rig && a.WEIGHTS_0,
    ]
      .map((i) => (i === undefined ? "" : uint(i, "accessor index")))
      .join("/");
    const previous = cache.get(key);
    if (previous) return previous;
    const data = geometry(doc, p, rig ? retained : storage, rig);
    cache.set(key, data);
    return data;
  };
}
