import type Jolt from "jolt-physics";
import { initialMemoryBytes } from "./world/memory.ts";
import { maxBodies } from "./world/validate.ts";

// Relative module URLs resolve beside the entry point, including unbundled deployments.
function modulePath(threads: number, moduleUrl?: string) {
  if (moduleUrl) return new URL(moduleUrl, import.meta.url).href;
  if (import.meta.url.startsWith("file:")) return "jolt-physics/wasm-compat";
  const file = threads
    ? "./jolt-physics.multithread.wasm-compat.js"
    : "./jolt-physics.wasm-compat.js";
  return new URL(file, import.meta.url).href;
}

export async function loadJolt(threads: number, moduleUrl?: string, signal?: AbortSignal) {
  const specifier = modulePath(threads, moduleUrl);
  const { default: init }: typeof import("jolt-physics") = await import(specifier);
  signal?.throwIfAborted();
  const J = await init();
  signal?.throwIfAborted();
  if (J.HEAPU8.byteLength !== initialMemoryBytes) throw Error("Unsupported Jolt heap size");
  const shared =
    typeof SharedArrayBuffer !== "undefined" && J.HEAPU8.buffer instanceof SharedArrayBuffer;
  if (shared !== Boolean(threads))
    throw new Error("Jolt module does not match requested threading mode");
  return J;
}

export function createEngine(J: typeof Jolt, threads: number) {
  const settings = new J.JoltSettings();
  const pairs = new J.ObjectLayerPairFilterTable(1);
  const broad = new J.BroadPhaseLayerInterfaceTable(1, 1);
  const layer = new J.BroadPhaseLayer(0);
  pairs.EnableCollision(0, 0);
  broad.MapObjectToBroadPhaseLayer(0, layer);
  J.destroy(layer);
  settings.mBroadPhaseLayerInterface = broad;
  settings.mObjectLayerPairFilter = pairs;
  settings.mObjectVsBroadPhaseLayerFilter = new J.ObjectVsBroadPhaseLayerFilterTable(
    broad,
    1,
    pairs,
    1,
  );
  settings.mMaxBodies = maxBodies;
  settings.mMaxWorkerThreads = threads;
  const engine = new J.JoltInterface(settings);
  J.destroy(settings);
  return engine;
}
