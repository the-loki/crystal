import { parseGLB } from "@crystal/gltf";
import type { Material, MaterialOptions, Mesh, Renderer } from "@crystal/renderer";
import type { Memory } from "@crystal/resources";
import { type TextureKind, Textures } from "@crystal/textures";

type Entry = { bytes: number; sha256: string } & (
  | { kind: "geometry"; unpacked: number }
  | { kind: TextureKind; width: number; height: number }
);
export type Archive = Readonly<Record<string, Entry>>;
const MiB = 1024 * 1024;

function limit(n: number, max: number) {
  if (!Number.isInteger(n) || n <= 0 || n > max) throw RangeError("Invalid asset size");
}

export function validateAsset(file: string, item: Entry) {
  const rule = item.kind === "geometry" ? /^[a-z0-9-]+\.glb\.gz$/ : /^[a-z0-9-]+\.webp$/;
  if (!rule.test(file) || !/^[a-zA-Z0-9+/]{43}=$/.test(item.sha256))
    throw Error("Invalid asset declaration");
  limit(item.bytes, 16 * MiB);
  if (item.kind === "geometry") limit(item.unpacked, 32 * MiB);
  else {
    limit(item.width, 2048);
    limit(item.height, 2048);
  }
}

export async function expand(blob: Blob, bytes: number) {
  limit(bytes, 32 * MiB);
  const result = new Uint8Array(bytes);
  const reader = blob.stream().pipeThrough(new DecompressionStream("gzip")).getReader();
  let cursor = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value.length > bytes - cursor) throw RangeError("GLB exceeds declared size");
      result.set(value, cursor);
      cursor += value.length;
    }
  } finally {
    await reader.cancel();
  }
  if (cursor !== bytes) throw RangeError("Unexpected GLB size");
  return result.buffer;
}

async function fetchFile(file: string, entry: Entry, signal: AbortSignal) {
  validateAsset(file, entry);
  const response = await fetch(`./assets/${file}`, {
    mode: "same-origin",
    credentials: "omit",
    redirect: "error",
    integrity: `sha256-${entry.sha256}`,
    signal,
  });
  if (!response.ok) throw Error(`Failed to load ${file} (${response.status})`);
  const blob = await response.blob();
  if (blob.size !== entry.bytes) throw RangeError("Unexpected asset size");
  return blob;
}

async function visit(
  files: Archive,
  load: (key: string, item: Entry, signal: AbortSignal) => Promise<void>,
  progress: (ratio: number) => void,
) {
  const controller = new AbortController();
  const items = Object.entries(files);
  const total = items.reduce((sum, [, item]) => sum + item.bytes, 0);
  let loaded = 0;
  let cursor = 0;
  const work = async () => {
    while (cursor < items.length) {
      const [file, item] = items[cursor++];
      try {
        await load(file, item, controller.signal);
        loaded += item.bytes;
        progress(loaded / total);
      } catch (error) {
        controller.abort(error);
        return;
      }
    }
  };
  await Promise.all([work(), work(), work()]);
  controller.signal.throwIfAborted();
}

export type GeometryMode = "virtual" | "classic" | "full";
export type Library = Awaited<ReturnType<typeof loadScenery>> & { detail?: GeometryMode };

export async function loadScenery(
  device: GPUDevice,
  renderer: Renderer,
  memory: Memory,
  files: Archive,
  progress: (ratio: number) => void = () => {},
) {
  const textures = new Textures(device, { memory });
  const maps = new Map<string, GPUTextureView>();
  const counts = new Map<Mesh, number>();
  const meshes = new Map<string, Mesh[]>();
  const materials = new Set<Material>();
  const sampler = device.createSampler({
    addressModeU: "repeat",
    addressModeV: "repeat",
    magFilter: "linear",
    minFilter: "linear",
    mipmapFilter: "linear",
    maxAnisotropy: 8,
  });
  let triangles = 0;
  function destroy() {
    for (const material of materials) material.destroy();
    for (const pieces of meshes.values()) for (const mesh of pieces) mesh.destroy();
    materials.clear();
    meshes.clear();
    counts.clear();
    maps.clear();
    textures.destroy();
  }
  async function load(file: string, item: Entry, signal: AbortSignal) {
    const scratch = memory.reserve(file, {
      ram: item.bytes + (item.kind === "geometry" ? item.unpacked : 0),
    });
    try {
      const blob = await fetchFile(file, item, signal);
      if (item.kind === "geometry") {
        const data = await expand(blob, item.unpacked);
        signal.throwIfAborted();
        const decoded = parseGLB(data, { memory });
        try {
          const parts: Mesh[] = [];
          meshes.set(file, parts);
          for (const { mesh } of decoded.primitives) {
            const part = renderer.createMesh(mesh);
            counts.set(part, mesh.indices.length / 3);
            parts.push(part);
            triangles += mesh.indices.length / 3;
          }
        } finally {
          decoded.destroy();
        }
      } else {
        const { kind, width, height } = item;
        const image = await textures.decode(blob, { kind, width, height, label: file, signal });
        maps.set(file, image.view);
      }
    } finally {
      scratch.release();
    }
  }
  try {
    await visit(files, load, progress);
  } catch (e) {
    destroy();
    throw e;
  }
  function map(name: string) {
    const view = maps.get(`${name}.webp`);
    if (!view) throw Error(`Unknown texture ${name}`);
    return view;
  }
  function surface(name: string, options: MaterialOptions = {}) {
    const albedoMap = map(`${name}-base`);
    const pbr = renderer.createMaterial({
      sampler,
      normalMap: map(`${name}-normal`),
      ormMap: map(`${name}-orm`),
      ...options,
    });
    materials.add(pbr);
    return { pbr, albedoMap };
  }
  function mesh(name: string, index = 0) {
    const result = meshes.get(`${name}.glb.gz`)?.[index];
    if (!result) throw Error(`Unknown geometry ${name} part ${index}`);
    return result;
  }
  return {
    mesh,
    map,
    surface,
    destroy,
    sampler,
    trianglesOf: (mesh: Mesh) => counts.get(mesh) ?? 0,
    stats: { triangles, ...textures.inspect() },
  };
}
