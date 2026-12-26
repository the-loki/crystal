import type { Optional } from "@crystal/core";
import type { Reply, Request } from "./messages.ts";
import type { PhysicsWorker, PhysicsWorkerOptions } from "./types.ts";

function connection(worker: Worker, timeoutMs: number) {
  let id = 0;
  let closed = false;
  let pending: Optional<(error: Error) => void>;
  function stop(reason: Error) {
    closed = true;
    worker.terminate();
    pending?.(reason);
  }

  worker.onerror = (event) => stop(new Error(event.message || "Physics worker failed"));
  worker.onmessageerror = () => stop(new Error("Invalid physics worker message"));

  async function call<T>(request: Request) {
    if (closed) throw new Error("Physics worker has been disposed");
    if (pending) throw new Error("Physics worker is busy");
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

export async function createPhysicsWorker(
  url: URL | string,
  options: PhysicsWorkerOptions,
): Promise<PhysicsWorker> {
  const { threads = 0, timeoutMs = 10000 } = options;
  if (!Number.isInteger(timeoutMs) || timeoutMs <= 0 || timeoutMs > 2147483647) {
    throw new RangeError("Invalid worker timeoutMs");
  }
  if (!Number.isInteger(threads) || threads < 0 || threads > 16) {
    throw new RangeError("Thread limit must be between 0 and 16");
  }
  if (threads && (!globalThis.crossOriginIsolated || typeof SharedArrayBuffer === "undefined")) {
    throw new Error("Threaded Jolt requires cross-origin isolation and shared memory");
  }
  let disposal: Optional<Promise<void>>;
  const link = connection(new Worker(url, { type: "module" }), timeoutMs);
  try {
    await link.call({ type: "open", options });
  } catch (error) {
    link.stop(new Error("Physics worker initialization failed"));
    throw error;
  }
  return {
    step: (count = 1, commands = []) => link.call({ type: "step", count, commands }),
    raycast: (origin, direction) => link.call({ type: "raycast", origin, direction }),
    inspect: () => link.call({ type: "inspect" }),
    dispose: () => (disposal ??= link.dispose()),
  };
}
