import type { Optional } from "@crystal/core";
import { type PhysicsBudget, reservePhysics } from "./memory.ts";
import type { Reply, Request } from "./messages.ts";
import type { PhysicsWorker, PhysicsWorkerOptions } from "./types.ts";
import { validateOptions } from "./validate.ts";

function connection(
  worker: Worker,
  timeoutMs: number,
  budget: PhysicsBudget,
  signal?: AbortSignal,
) {
  let id = 0;
  let closed = false;
  let pending: Optional<(error: unknown) => void>;
  function abort() {
    stop(signal?.reason);
  }
  function stop(reason: unknown) {
    if (closed) return;
    closed = true;
    signal?.removeEventListener("abort", abort);
    worker.terminate();
    pending?.(reason);
    budget.release();
  }
  signal?.addEventListener("abort", abort, { once: true });
  worker.onerror = (event) => stop(new Error(event.message || "Physics worker failed"));
  worker.onmessageerror = () => stop(new Error("Invalid physics worker message"));

  async function call<T>(request: Request) {
    if (closed) throw new Error("Physics worker has been disposed");
    if (pending) throw new Error("Physics worker is busy");
    const lease = request.type === "step" ? budget.snapshot() : undefined;
    const serial = ++id;
    const timer = setTimeout(
      () => stop(new Error(`Physics worker ${request.type} timed out`)),
      timeoutMs,
    );
    try {
      return await new Promise<T>((resolve, reject) => {
        pending = reject;
        worker.onmessage = ({ data }: MessageEvent<Reply<T>>) => {
          if (data?.id !== serial) return;
          if ("error" in data) reject(new Error(data.error));
          else resolve(data.result);
        };
        worker.postMessage({ id: serial, request });
      });
    } finally {
      lease?.release();
      clearTimeout(timer);
      pending = undefined;
      worker.onmessage = null;
    }
  }

  async function dispose() {
    if (closed) return;
    const reason = new Error("Physics worker has been disposed");
    if (pending) return stop(reason);
    try {
      await call({ type: "dispose" });
    } finally {
      stop(reason);
    }
  }
  return { call, dispose, stop };
}

function validate(threads: number, timeoutMs: number) {
  if (!Number.isInteger(timeoutMs) || timeoutMs <= 0 || timeoutMs > 2147483647) {
    throw new RangeError("Invalid worker timeoutMs");
  }
  if (!Number.isInteger(threads) || threads < 0 || threads > 16) {
    throw new RangeError("Thread limit must be between 0 and 16");
  }
  if (threads && (!globalThis.crossOriginIsolated || typeof SharedArrayBuffer === "undefined")) {
    throw new Error("Threaded Jolt requires cross-origin isolation and shared memory");
  }
}

export async function createPhysicsWorker(
  url: URL | string,
  options: PhysicsWorkerOptions,
): Promise<PhysicsWorker> {
  const { memory, signal, threads = 0, timeoutMs = 10000, ...scene } = options;
  signal?.throwIfAborted();
  validate(threads, timeoutMs);
  validateOptions(scene);
  const budget = reservePhysics(scene, threads, memory);
  let worker: Worker;
  try {
    worker = new Worker(url, { type: "module" });
  } catch (error) {
    budget.release();
    throw error;
  }
  const link = connection(worker, timeoutMs, budget, signal);
  try {
    signal?.throwIfAborted();
    await link.call({ type: "open", options: { ...scene, threads } });
  } catch (error) {
    link.stop(error);
    throw error;
  }
  return remote(link);
}

function remote(link: ReturnType<typeof connection>): PhysicsWorker {
  let disposal: Optional<Promise<void>>;
  return {
    step: (count = 1, commands = []) => link.call({ type: "step", count, commands }),
    raycast: (origin, direction) => link.call({ type: "raycast", origin, direction }),
    inspect: () => link.call({ type: "inspect" }),
    dispose: () => (disposal ??= link.dispose()),
  };
}
