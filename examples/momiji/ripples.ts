import type { Memory } from "@crystal/engine";
import { proceduralTiles, VirtualTexture } from "@crystal/virtual-texture";
import { noise } from "./mountains.ts";

export function lakeTiles(device: GPUDevice, memory: Memory) {
  const source = proceduralTiles(64, (u, v, level) => {
    const macro = noise(u * 84, v * 196);
    const fine = noise(u * 227, v * 571);
    const blend = level / 5;
    return [255 * (macro + (fine - macro) * blend), noise(u * 119, v * 258) * 255, 0, 255];
  });
  return new VirtualTexture(device, {
    memory,
    maxLevel: 5,
    capacity: 64,
    maxLoads: 4,
    maxUploads: 4,
    source,
  });
}
