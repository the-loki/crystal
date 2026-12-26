import type { Memory, Reservation } from "@crystal/resources";
import { meshBytes, validateMesh } from "./terrain.ts";
import type { PhysicsOptions, Shape, StaticChanges } from "./types.ts";

import { maxBodies } from "./validate.ts";

export const initialMemoryBytes = 128 * 1024 ** 2;

export const bodyBytes = 512;

function staging(bodies: readonly { shape: Shape }[], memory?: Memory) {
  const bytes = meshBytes(bodies);
  if (bytes) return memory?.reserve("Jolt mesh staging", { ram: bytes });
}

function staticReservations(memory?: Memory) {
  const records: Reservation[] = [];
  function trim(count: number) {
    while (records.length > count) records.pop()?.release();
  }
  return {
    prepare({ add = [], remove = [] }: StaticChanges) {
      if (!Array.isArray(add) || !Array.isArray(remove))
        throw TypeError("Expected static body arrays");
      if (add.length > maxBodies || remove.length > maxBodies)
        throw RangeError("Static batch exceeds Jolt capacity");
      for (const item of add) if (item.shape.type === "mesh") validateMesh(item.shape);
      const copy = staging(add, memory);
      if (!memory || add.length === remove.length) return () => copy?.release();
      const before = records.length;
      const after = Math.max(0, before + add.length - remove.length);
      // Check the whole batch first, then keep independently releasable records.
      try {
        if (after > before + 1)
          memory.reserve("Jolt static batch", { ram: (after - before) * bodyBytes }).release();
        while (records.length < after)
          records.push(memory.reserve("Jolt static record", { ram: bodyBytes }));
      } catch (error) {
        copy?.release();
        trim(before);
        throw error;
      }
      return (accepted: boolean) => {
        copy?.release();
        trim(accepted ? after : before);
      };
    },
    dispose: () => trim(0),
  };
}

export function reservePhysics(options: PhysicsOptions, threads: number, memory?: Memory) {
  const statics = staticReservations(memory);
  const characters = options.characters?.length ?? 0;
  const n = options.bodies.length + characters;
  const vehicles = options.vehicles?.length ?? 0;
  const runtimes = threads ? 17 : 1;
  const estimatedJsBytes =
    runtimes * 8 * 1024 ** 2 +
    n * bodyBytes +
    (vehicles + characters) * 4096 +
    (options.watchContacts?.length ?? 0) * 128;
  const snapshotBytes =
    options.bodies.filter((body) => body.reportVelocity).length * 192 +
    characters * 256 +
    vehicles * 1024 +
    n * (Uint32Array.BYTES_PER_ELEMENT + 7 * Float32Array.BYTES_PER_ELEMENT);
  const lease = memory?.reserve("Jolt WASM heap + JS estimate", {
    ram: initialMemoryBytes + estimatedJsBytes,
  });
  return {
    staging: (items: PhysicsOptions["bodies"]) => staging(items, memory),
    statics: statics.prepare,
    info: { initialMemoryBytes, estimatedJsBytes, snapshotBytes },
    snapshot() {
      if (snapshotBytes) return memory?.reserve("Jolt snapshot", { ram: snapshotBytes });
    },
    release() {
      statics.dispose();
      lease?.release();
    },
  };
}

export type PhysicsBudget = ReturnType<typeof reservePhysics>;
