import type { Memory } from "@crystal/resources";
import type { PhysicsOptions } from "./types.ts";

export const initialMemoryBytes = 128 * 1024 ** 2;

export function reservePhysics(options: PhysicsOptions, threads: number, memory?: Memory) {
  const n = options.bodies.length;
  const runtimes = threads ? 17 : 1;
  const estimatedJsBytes =
    runtimes * 8 * 1024 ** 2 + n * 512 + (options.watchContacts?.length ?? 0) * 128;
  const snapshotBytes = n * (Uint32Array.BYTES_PER_ELEMENT + 7 * Float32Array.BYTES_PER_ELEMENT);
  const lease = memory?.reserve("Jolt WASM heap + JS estimate", {
    ram: initialMemoryBytes + estimatedJsBytes,
  });
  return {
    info: { initialMemoryBytes, estimatedJsBytes, snapshotBytes },
    snapshot() {
      if (snapshotBytes) return memory?.reserve("Jolt snapshot", { ram: snapshotBytes });
    },
    release() {
      lease?.release();
    },
  };
}

export type PhysicsBudget = ReturnType<typeof reservePhysics>;
