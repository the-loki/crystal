import type { Optional } from "@crystal/core";
import { multiply } from "@crystal/geometry";
import { type Dispatch, dispatch } from "./dispatch.ts";
import type { TemporalFrame } from "./frame.ts";
import type { Backend, Selected } from "./select.ts";

export interface NativeContext {
  acquire(job: Dispatch): undefined;
  evaluate(job: Dispatch): undefined;
  publish(job: Dispatch): undefined;
  cancel(job: Dispatch): undefined;
  retire(after: Optional<string>): undefined;
}

export interface NativeHost {
  device: string;
  api: Backend;
  open(selected: Selected, first: Dispatch): NativeContext;
}

interface History {
  context: NativeContext;
  mode: string;
  index: number;
  viewProjection: Float32Array;
  after: string;
}

function configuration(frame: TemporalFrame) {
  const { quality, output, color, camera, exposure, responsive } = frame;
  return JSON.stringify([
    quality,
    color.width,
    color.height,
    output.width,
    output.height,
    camera.invertedDepth,
    Boolean(exposure),
    Boolean(responsive),
  ]);
}

export class TemporalSession {
  readonly #views = new Map<string, History>();
  readonly #selected: Selected;
  readonly #host: NativeHost;
  #destroyed = false;
  #busy = false;

  constructor(selected: Selected, host: NativeHost) {
    if (selected.device !== host.device || selected.api !== host.api)
      throw Error("Host device mismatch");
    this.#selected = selected;
    this.#host = host;
  }

  run(frame: TemporalFrame): Dispatch {
    if (this.#destroyed) throw Error("Temporal session destroyed");
    if (this.#busy) throw Error("Temporal session is busy");
    this.#busy = true;
    try {
      return this.#record(frame);
    } finally {
      this.#busy = false;
    }
  }

  #record(frame: TemporalFrame) {
    const { index, view, command } = frame;
    const last = this.#views.get(view);
    if (last && index <= last.index) throw Error("Repeated or out-of-order frame");
    const mode = configuration(frame);
    const reuse = last?.mode === mode ? last : undefined;
    const previous =
      reuse && index === reuse.index + 1 && !frame.reset ? reuse.viewProjection : undefined;
    const job = dispatch(this.#selected, frame, previous);
    const viewProjection = multiply(frame.camera.projection, frame.camera.view);
    if (!reuse) this.#retire(view);
    const context = reuse?.context ?? this.#host.open(this.#selected, job);
    try {
      context.acquire(job);
      context.evaluate(job);
      context.publish(job);
    } catch (error) {
      this.#views.delete(view);
      try {
        context.cancel(job);
      } finally {
        context.retire(reuse?.after);
      }
      throw error;
    }
    this.#views.set(view, { context, mode, index, viewProjection, after: command.outputReady });
    return job;
  }

  #retire(view: string) {
    const last = this.#views.get(view);
    if (!last) return;
    this.#views.delete(view);
    last.context.retire(last.after);
  }

  release(view: string) {
    if (this.#busy) throw Error("Temporal session is busy");
    this.#retire(view);
  }

  destroy() {
    if (this.#busy) throw Error("Temporal session is busy");
    this.#destroyed = true;
    for (const view of this.#views.keys()) this.#retire(view);
  }
}
