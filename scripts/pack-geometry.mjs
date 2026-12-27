import { createHash } from "node:crypto";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { parseGLB } from "../packages/content/gltf/src/index.ts";
import {
  bounded,
  filename,
  layout,
  limits,
  MiB,
} from "../packages/content/streaming/src/archive/codec.ts";
import { compileMesh } from "../packages/content/streaming/src/compiler/index.ts";

// The compiler emits a depth-first hierarchy. Keep siblings together, with a separate root.
function* groups(table) {
  yield [0];
  let group = [],
    used = 0;
  for (const { children } of table) {
    if (!children.length) continue;
    const bytes = children.reduce((n, id) => n + table[id].bytes, 0);
    if (group.length && used + bytes > 2 * MiB) {
      yield group;
      group = [];
      used = 0;
    }
    group.push(...children);
    used += bytes;
  }
  if (group.length) yield group;
}

// Transpose into byte planes so repeated high bits and zero bytes fit gzip's short window.
function planes(src, out, start, n, stride, delta) {
  for (let col = 0; col < stride; col++) {
    let previous = 0;
    for (let i = 0; i < n; i++) {
      const word = src[i * stride + col],
        d = delta ? word ^ previous : word;
      previous = word;
      out[start + i] = d;
      out[start + n + i] = d >>> 8;
      out[start + 2 * n + i] = d >>> 16;
      out[start + 3 * n + i] = d >>> 24;
    }
    start += 4 * n;
  }
  return start;
}

function dictionary(count, stride) {
  const raw = new Uint32Array(count * stride);
  const buffer = Buffer.from(raw.buffer);
  const ids = new Map();
  const refs = new Uint32Array(count);
  let cursor = 0;
  function add(words, n) {
    for (let i = 0; i < n; i++) {
      const at = ids.size * stride;
      for (let k = 0; k < 12; k++) raw[at + k] = words[i * 12 + k];
      if (stride >= 16) for (let k = 0; k < 4; k++) raw[at + 12 + k] = words[n * 12 + i * 4 + k];
      if (stride % 2) raw[at + stride - 1] = words[(stride - 1) * n + i];
      const key = buffer.toString("latin1", at * 4, (at + stride) * 4);
      const found = ids.get(key);
      if (found === undefined) ids.set(key, ids.size);
      else refs[cursor] = found + 1;
      cursor++;
    }
  }
  function finish(codes) {
    const out = new Uint8Array(4 + ids.size * stride * 4 + refs.byteLength + codes.byteLength);
    new Uint32Array(out.buffer)[0] = ids.size;
    const start = planes(raw, out, 4, ids.size, stride, true);
    planes(refs, out, start, count, 1, false);
    planes(codes, out, start + refs.byteLength, codes.length, 1, false);
    return out;
  }
  return { add, finish };
}

function encode({ manifest, pages }, ids) {
  const { vertices, indices, stride } = layout(manifest, ids);
  const dict = dictionary(vertices, stride);
  const codes = new Uint32Array(indices);
  let at = 0;
  for (const id of ids) {
    const bytes = pages[id],
      n = manifest.pages[id].vertices;
    const words = new Uint32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4);
    dict.add(words, n);
    // First use assigns consecutive indices in each page. New vertices cost zero.
    let next = 0;
    for (const index of words.subarray(n * stride)) {
      if (index > next) throw Error("Expected indices in first-use order");
      codes[at++] = next - index;
      if (index === next) next++;
    }
  }
  return dict.finish(codes);
}

function compress(data, max) {
  const bytes = gzipSync(data, { level: 9 });
  bytes[9] = 255; // Avoid a platform-specific OS field in the gzip header.
  const sha256 = createHash("sha256").update(bytes).digest("base64");
  return { data: bytes, ref: { sha256, bytes: bounded(bytes.length, max) } };
}

export async function* compileSource(input, leafTriangles, weldNormalDegrees) {
  bounded((await stat(input)).size, 64 * MiB);
  const glb = parseGLB(gunzipSync(await readFile(input), { maxOutputLength: 128 * MiB }));
  try {
    bounded(glb.primitives.length, limits.parts);
    for (const { mesh } of glb.primitives)
      yield compileMesh(mesh, { leafTriangles, metric: "surface", weldNormalDegrees });
  } finally {
    glb.destroy();
  }
}

async function pack(input, out, leafTriangles, weldNormalDegrees) {
  const parts = [],
    written = new Set();
  let pages = 0,
    stored = 0,
    rootBytes = 0,
    decodedBytes = 0;
  for await (const compiled of compileSource(input, leafTriangles, weldNormalDegrees)) {
    const { manifest } = compiled,
      blocks = [];
    pages += manifest.pages.length;
    decodedBytes += compiled.pages.reduce((n, p) => n + p.length, 0);
    for (const ids of groups(manifest.pages)) {
      const packed = encode(compiled, ids);
      const unpacked = bounded(packed.length, limits.packed);
      const { ref, data } = compress(packed, limits.packed);
      if (!written.has(ref.sha256)) {
        await writeFile(join(out, filename(ref.sha256)), data);
        written.add(ref.sha256);
        stored += data.length;
        if (ids[0] === 0) rootBytes += data.length;
      }
      blocks.push({ ...ref, unpacked, pages: ids });
    }
    parts.push({ manifest, blocks });
  }
  const directory = Buffer.from(JSON.stringify({ version: 1, parts }));
  bounded(directory.byteLength, limits.directory);
  const { ref, data } = compress(directory, limits.index);
  const file = "index.cgb";
  await writeFile(join(out, file), data);
  return {
    file,
    ...ref,
    parts: parts.length,
    pages,
    blocks: written.size,
    rootBytes,
    totalBytes: stored + data.length,
    decodedBytes,
  };
}

if (import.meta.main) {
  const [input, out, leaf, weld = "0", ...extra] = process.argv.slice(2);
  if (!input || !out || !leaf || extra.length)
    throw Error("Expected <source.glb.gz> <out-dir> <leafTriangles> [weldNormalDegrees]");
  await mkdir(out, { recursive: true });
  console.log(JSON.stringify(await pack(input, out, Number(leaf), Number(weld))));
}
