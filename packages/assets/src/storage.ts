import type { Optional } from "@crystal/core";
import type { Lease, Memory, Reservation, Size } from "@crystal/resources";

export interface AssetSource<T> {
  staging?: Size;
  resident?: Size;
  load(context: { id: string; memory: Memory; signal: AbortSignal }): T | Promise<T>;
  dispose?(value: T): void | Promise<void>;
}

function size({ ram = 0, vram = 0 }: Size = {}) {
  if (!Number.isSafeInteger(ram) || ram < 0 || !Number.isSafeInteger(vram) || vram < 0)
    throw RangeError("Invalid asset size");
  return { ram, vram };
}

export function prepare<T>(source: AssetSource<T>) {
  const staging = size(source.staging);
  const resident = size(source.resident);
  const peak = size({ ram: staging.ram + resident.ram, vram: staging.vram + resident.vram });
  return {
    staging,
    resident,
    peak,
    load: source.load.bind(source),
    dispose: source.dispose?.bind(source),
  };
}

function reserve(
  memory: Memory,
  id: string,
  source: Pick<ReturnType<typeof prepare>, "staging" | "resident" | "peak">,
) {
  const { staging, resident, peak } = source;
  const scratch = Boolean(staging.ram || staging.vram);
  const live = Boolean(resident.ram || resident.vram);
  if (scratch && live) memory.reserve(`Asset peak ${id}`, peak).release();
  const claim = live ? memory.reserve(`Asset ${id}`, resident) : undefined;
  try {
    const temp = scratch ? memory.reserve(`Decode ${id}`, staging) : undefined;
    return { claim, temp };
  } catch (error) {
    claim?.release();
    throw error;
  }
}

export async function load<T>(
  source: ReturnType<typeof prepare<T>>,
  id: string,
  memory: Memory,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const { claim, temp } = reserve(memory, id, source);
  try {
    signal.throwIfAborted();
    const value = await source.load({ id, memory, signal });
    return { value, claim };
  } catch (error) {
    claim?.release();
    throw error;
  } finally {
    temp?.release();
  }
}

function lease<T>(active: Optional<{ value: T; release: Reservation["release"] }>): Lease<T> {
  return {
    get value() {
      if (!active) throw Error("Asset lease was released");
      return active.value;
    },
    release(after) {
      const owned = active;
      active = undefined;
      owned?.release(after);
    },
  };
}

export function shared<T>(value: T, cleanup: (wait?: Promise<unknown>) => void) {
  let refs = 0;
  const fences = new Set<Promise<unknown>>();
  function release(after?: Promise<unknown>) {
    if (after) {
      fences.add(after);
      const clear = () => fences.delete(after);
      after.then(clear, clear);
    }
    if (--refs === 0) cleanup(fences.size ? Promise.allSettled(fences) : undefined);
  }
  return {
    get refs() {
      return refs;
    },
    acquire() {
      refs++;
      return lease({ value, release });
    },
  };
}
