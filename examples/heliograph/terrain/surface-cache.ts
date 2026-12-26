import { pageId } from "@crystal/pages";
import type { Memory, ResourceScope } from "@crystal/resources";
import { createPackedCache, withPackedBytes } from "@crystal/streaming";
import { VirtualTexture } from "@crystal/virtual-texture";
import { unpackRelief } from "./relief.ts";
import { reliefPages } from "./relief-pages.ts";

function entry(i: number) {
  const url = new URL(`./assets/relief/${i}.bin.gz`, document.baseURI);
  return { ...reliefPages[i], url, unpacked: 258 * 258 * 2 };
}

export function createRelief(device: GPUDevice, memory: Memory, scope: ResourceScope) {
  return withPackedBytes(entry(0), memory, (bytes) => {
    const cache = scope.own(createPackedCache(memory, 6 * 1024 ** 2));
    const source = {
      tileSize: 256,
      root: () => unpackRelief(bytes),
      load: ({ level, x, y }: { level: number; x: number; y: number }, signal: AbortSignal) =>
        cache.read(entry(pageId(level, x, y)), unpackRelief, signal),
    };
    const vt = new VirtualTexture(device, {
      source,
      memory,
      capacity: 40,
      maxLevel: 3,
      maxUploads: 4,
      maxLoads: 4,
    });
    bytes = new Uint8Array(0);
    return vt;
  });
}
