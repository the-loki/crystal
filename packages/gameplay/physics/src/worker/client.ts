import type { Optional } from "@crystal/core";
import type { PhysicsWorker, PhysicsWorkerOptions } from "../types.ts";
import { type PhysicsBudget, reservePhysics } from "../world/memory.ts";
import { validateOptions } from "../world/validate.ts";
import type { Reply, Request } from "./messages.ts";

class Connection {
  #worker: Worker;
  #timeout: number;
  #budget: PhysicsBudget;
  #signal: Optional<AbortSignal>;
  #pending: Optional<(error: unknown) => void>;
  #id = 0;
  #closed = false;

  constructor(worker: Worker, timeoutMs: number, budget: PhysicsBudget, signal?: AbortSignal) {
    this.#worker = worker;
    this.#timeout = timeoutMs;
    this.#budget = budget;
    this.#signal = signal;
    signal?.addEventListener("abort", this.#abort, { once: true });
    worker.onerror = (event) => this.stop(new Error(event.message || "Physics worker failed"));
    worker.onmessageerror = () => this.stop(new Error("Invalid physics worker message"));
  }
  #abort = () => this.stop(this.#signal?.reason);

  stop(reason: unknown) {
    if (this.#closed) return;
    this.#closed = true;
    this.#signal?.removeEventListener("abort", this.#abort);
    this.#worker.terminate();
    this.#pending?.(reason);
    this.#budget.release();
  }

  #exchange<T>(request: Request) {
    const id = ++this.#id;
    return new Promise<T>((resolve, reject) => {
      this.#pending = reject;
      this.#worker.onmessage = ({ data }: MessageEvent<Reply<T>>) => {
        if (data?.id !== id) return;
        if ("error" in data) reject(new Error(data.error));
        else resolve(data.result);
      };
      this.#worker.postMessage({ id, request });
    });
  }

  async call<T>(request: Request) {
    if (this.#closed) throw new Error("Physics worker has been disposed");
    if (this.#pending) throw new Error("Physics worker is busy");
    const lease = request.type === "step" ? this.#budget.snapshot() : undefined;
    const finish = request.type === "statics" ? this.#budget.statics(request.changes) : undefined;
    const staging =
      request.type === "open" ? this.#budget.staging(request.options.bodies) : undefined;
    const timer = setTimeout(
      () => this.stop(new Error(`Physics worker ${request.type} timed out`)),
      this.#timeout,
    );
    try {
      const result = await this.#exchange<T>(request);
      finish?.(true);
      return result;
    } catch (error) {
      finish?.(false);
      throw error;
    } finally {
      lease?.release();
      staging?.release();
      clearTimeout(timer);
      this.#pending = undefined;
      this.#worker.onmessage = null;
    }
  }

  async dispose() {
    if (this.#closed) return;
    const reason = new Error("Physics worker has been disposed");
    if (this.#pending) return this.stop(reason);
    try {
      await this.call({ type: "dispose" });
    } finally {
      this.stop(reason);
    }
  }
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
  const link = new Connection(worker, timeoutMs, budget, signal);
  try {
    signal?.throwIfAborted();
    await link.call({ type: "open", options: { ...scene, threads } });
  } catch (error) {
    link.stop(error);
    throw error;
  }
  return remote(link);
}

function remote(link: Connection): PhysicsWorker {
  let disposal: Optional<Promise<void>>;
  return {
    updateStatics: (changes) => link.call({ type: "statics", changes }),
    step: (count = 1, commands = []) => link.call({ type: "step", count, commands }),
    raycast: (origin, direction, options) =>
      link.call({ type: "raycast", ray: { ...options, origin, direction } }),
    raycasts: (rays) => link.call({ type: "rays", rays }),
    inspect: () => link.call({ type: "inspect" }),
    dispose: () => (disposal ??= link.dispose()),
  };
}
