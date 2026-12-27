import { Jobs } from "@crystal/jobs";
import { jobOperations } from "@crystal/jobs/agent";
import { irradianceOperations } from "@crystal/lights/baked/agent";
import {
  type IrradianceBake,
  type IrradianceBrick,
  IrradianceVolume,
  irradianceSize,
} from "@crystal/lights/baked/volume";
import type { Vec3 } from "@crystal/renderer";
import { type Memory, ResourceScope } from "@crystal/resources";

export interface Region extends Omit<IrradianceBake, "grid"> {
  id: string;
  fade: number;
}

export async function createLighting(
  device: GPUDevice,
  memory: Memory,
  grid: Vec3,
  regions: readonly Region[],
) {
  const options = { memory, grid, capacity: regions.length };
  const { brickBytes } = irradianceSize(options);
  if (new Set(regions.map((r) => r.id)).size !== regions.length)
    throw RangeError("Duplicate lighting region");
  return ResourceScope.load(async (scope) => {
    const ticket = memory.reserve("Baked lighting partitions", {
      ram: brickBytes * regions.length,
    });
    const sources = new Map<string, () => IrradianceBrick>();
    scope.defer(() => {
      sources.clear();
      ticket.release();
    });
    const workers = new Jobs<IrradianceBake, IrradianceBrick>({
      url: new URL("./probe-worker.js", import.meta.url),
      workers: Math.min(regions.length, 2),
      maxQueue: regions.length,
      memory,
    });
    const volume = scope.own(new IrradianceVolume(device, options));
    try {
      const bakes = await Promise.all(
        regions.map(({ id, fade, ...cell }) =>
          workers.run({ ...cell, grid }, { bytes: 128 * 1024 }),
        ),
      );
      for (const [i, { value }] of bakes.entries()) {
        const { id, fade } = regions[i];
        volume.load(id, value, fade);
        sources.set(id, () => value);
      }
    } finally {
      workers.dispose();
    }
    const operations = [
      ...jobOperations(workers),
      ...irradianceOperations(volume, "stage.irradiance", sources),
    ];
    return { volume, operations };
  });
}
