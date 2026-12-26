import { pageId } from "@crystal/pages";
import type { Memory } from "@crystal/resources";
import { withPackedBytes } from "@crystal/streaming";
import { VirtualTexture } from "@crystal/virtual-texture";
import { unpackRelief } from "./relief.ts";
import { reliefPages } from "./relief-pages.ts";

function entry(i: number) {
  const url = new URL(`./assets/relief/${i}.bin.gz`, document.baseURI);
  return { ...reliefPages[i], url, unpacked: 258 * 258 * 2 };
}

export function createRelief(device: GPUDevice, memory: Memory) {
  return withPackedBytes(entry(0), memory, (bytes) => {
    const source = {
      tileSize: 256,
      root: () => unpackRelief(bytes),
      load: ({ level, x, y }: { level: number; x: number; y: number }, signal: AbortSignal) =>
        withPackedBytes(entry(pageId(level, x, y)), memory, unpackRelief, signal),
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
