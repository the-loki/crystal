import type { Memory, Reservation } from "@crystal/resources";
import type { PhysicsOptions, StaticChanges } from "./types.ts";

import { maxBodies } from "./validate.ts";

export const initialMemoryBytes = 128 * 1024 ** 2;

export const bodyBytes = 512;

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
      if (!memory || add.length === remove.length) return;
      const before = records.length;
      const after = Math.max(0, before + add.length - remove.length);
      // Check the whole batch first, then keep independently releasable records.
      if (after > before + 1)
        memory.reserve("Jolt static batch", { ram: (after - before) * bodyBytes }).release();
      try {
        while (records.length < after)
          records.push(memory.reserve("Jolt static record", { ram: bodyBytes }));
      } catch (error) {
        trim(before);
        throw error;
      }
      return (accepted: boolean) => trim(accepted ? after : before);
    },
    dispose: () => trim(0),
  };
}

export function reservePhysics(options: PhysicsOptions, threads: number, memory?: Memory) {
  const statics = staticReservations(memory);
  const n = options.bodies.length;
  const runtimes = threads ? 17 : 1;
  const estimatedJsBytes =
    runtimes * 8 * 1024 ** 2 + n * bodyBytes + (options.watchContacts?.length ?? 0) * 128;
  const snapshotBytes = n * (Uint32Array.BYTES_PER_ELEMENT + 7 * Float32Array.BYTES_PER_ELEMENT);
  const lease = memory?.reserve("Jolt WASM heap + JS estimate", {
    ram: initialMemoryBytes + estimatedJsBytes,
  });
  return {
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
