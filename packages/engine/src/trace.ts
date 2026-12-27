import { operation, schema as s } from "@crystal/agent";
import type { Nullable, Optional, SystemTiming } from "@crystal/core";
import type { GPUFrame, Surface } from "@crystal/gpu";
import { type PassTiming, tracePasses } from "@crystal/graph";
import type { Memory } from "@crystal/resources";
import type { Frame } from "./index.ts";
import {
  type GPUSummary,
  GPUTimer,
  type Measurement,
  type TimedPass,
  type TimingMode,
} from "./timestamps.ts";

export type FrameSource = "clock" | "step" | "render" | "capture" | "replay";
type Host = { readonly tick: number; readonly resources: Memory };
type Draw = (frame: Frame) => void;
type DrawTiming = { plugin: string; cpuEncodeMs: number; failed: boolean };

// Keep the last entry even for a long catch-up so a terminal failure stays visible.
function retain<T>(rows: T[], item: T) {
  rows[Math.min(rows.length, 255)] = item;
}

class Sample {
  #start = performance.now();
  #systems: SystemTiming[] = [];
  #draws: DrawTiming[] = [];
  #passes: (PassTiming & { plugin: string })[] = [];
  #totals = { events: 0, systems: 0, draws: 0, passes: 0, systemWallMs: 0, cpuEncodeMs: 0 };
  #frame: Nullable<number> = null;
  #gpu: GPUSummary;
  #gpuPasses: TimedPass[] = [];
  #timer: Optional<GPUTimer>;
  #measurement: Optional<Measurement>;

  constructor(mode: TimingMode, timer?: GPUTimer) {
    this.#gpu = {
      status: mode === "available" ? "no-frame" : mode,
      ms: null,
      passes: 0,
      skipped: 0,
    };
    this.#timer = timer;
  }

  begin(frame: GPUFrame) {
    this.#frame = frame.frame;
    this.#measurement = this.#timer?.begin(frame, this.#gpu, this.#gpuPasses);
  }

  end() {
    this.#measurement?.end();
  }

  system = (timing: SystemTiming) => {
    this.#totals.events += timing.events;
    this.#totals.systems++;
    this.#totals.systemWallMs += timing.wallMs;
    timing.plugin = timing.plugin.slice(0, 128);
    retain(this.#systems, timing);
  };

  draw(name: string, draw: Draw, frame: Frame) {
    const plugin = name.slice(0, 128);
    if (this.#measurement) this.#measurement.plugin = plugin;
    const start = performance.now();
    let failed = true;
    try {
      tracePasses(
        (timing) => {
          this.#totals.passes++;
          retain(this.#passes, { ...timing, name: timing.name.slice(0, 128), plugin });
        },
        () => draw(frame),
        this.#measurement,
      );
      failed = false;
    } finally {
      const cpuEncodeMs = performance.now() - start;
      this.#totals.draws++;
      this.#totals.cpuEncodeMs += cpuEncodeMs;
      retain(this.#draws, { plugin, cpuEncodeMs, failed });
    }
  }

  finish(sequence: number, source: FrameSource, startTick: number, host: Host, failed: boolean) {
    this.#measurement?.cancel();
    const summary = {
      sequence,
      source,
      frame: this.#frame,
      gpu: this.#gpu,
      startTick,
      tick: host.tick,
      failed,
      wallMs: performance.now() - this.#start,
      ...this.#totals,
      truncated:
        this.#totals.systems > this.#systems.length ||
        this.#totals.draws > this.#draws.length ||
        this.#totals.passes > this.#passes.length ||
        this.#gpu.skipped > 0,
      ...host.resources.usage(),
    };
    return {
      summary,
      systems: this.#systems,
      draws: this.#draws,
      passes: this.#passes,
      gpuPasses: this.#gpuPasses,
    };
  }
}

export type TraceFrame = ReturnType<Sample["finish"]>;

export class FrameTrace {
  enabled = false;
  current: Optional<Sample>;
  #sequence = 0;
  #base = 0;
  #counter = 0;
  #capacity = 60;
  #every = 1;
  #frames: TraceFrame[] = [];
  #device: GPUDevice;
  #capability: TimingMode;
  #memory: Memory;
  #gpu: TimingMode = "disabled";
  #timer: Optional<GPUTimer>;

  constructor(surface: Surface, memory: Memory) {
    this.#device = surface.device;
    this.#capability = surface.gpuTiming;
    this.#memory = memory;
    this.#device.lost.then(() => {
      this.#capability = "lost";
      if (this.#gpu !== "disabled") this.#configureGPU("lost", 0);
    });
  }

  #slot(sequence: number) {
    return (sequence - this.#base - 1) % this.#capacity;
  }

  async measure<T>(source: FrameSource, host: Host, run: () => T | Promise<T>): Promise<T> {
    if (!this.enabled || this.#counter++ % this.#every) return run();
    const tick = host.tick;
    const sample = new Sample(this.#gpu, this.#timer);
    this.current = sample;
    let failed = true;
    try {
      const value = await run();
      failed = false;
      return value;
    } finally {
      if (this.current === sample) {
        this.current = undefined;
        const sequence = ++this.#sequence;
        this.#frames[this.#slot(sequence)] = sample.finish(sequence, source, tick, host, failed);
      }
    }
  }

  configure({ enabled = false, every = 1, capacity = 60, gpu = false, gpuSlots = 3 } = {}) {
    this.enabled = enabled;
    this.current = undefined;
    this.#frames = [];
    this.#base = this.#sequence;
    this.#counter = 0;
    this.#capacity = capacity;
    this.#every = every;
    this.#configureGPU(enabled && gpu ? this.#capability : "disabled", gpuSlots);
    return { enabled, every, capacity, gpu: this.#gpu, gpuSlots: this.#timer?.limit ?? 0 };
  }

  #configureGPU(mode: TimingMode, limit: number) {
    this.#gpu = mode;
    if (this.#gpu === "available" && this.#timer?.limit === limit) return;
    this.#timer?.dispose();
    this.#timer =
      this.#gpu === "available" ? new GPUTimer(this.#device, this.#memory, limit) : undefined;
  }

  frames({ after, limit = 8 }: { after?: number; limit?: number }) {
    const count = this.#frames.length;
    const oldest = this.#sequence - count + 1;
    const start = Math.max(oldest, (after ?? this.#sequence - limit) + 1);
    const items = [];
    for (let i = start; i <= this.#sequence && items.length < limit; i++) {
      items.push(this.#frames[this.#slot(i)].summary);
    }
    return {
      enabled: this.enabled,
      gpu: this.#gpu,
      gpuSlots: this.#timer?.limit ?? 0,
      capacity: this.#capacity,
      every: this.#every,
      count,
      oldest: count ? oldest : null,
      items,
      more: start + limit <= this.#sequence,
    };
  }

  operations() {
    return [
      operation({
        id: "trace.configure",
        summary:
          "Reset trace. Sample CPU every Nth frame from next frame. GPU timestamps need gpuTiming at startup. gpuSlots limits pending readbacks (default 3)",
        permission: "debug",
        input: s.object({
          enabled: s.boolean(),
          gpu: s.optional(s.boolean()),
          gpuSlots: s.optional(s.integer({ minimum: 1, maximum: 32 })),
          every: s.optional(s.integer({ minimum: 1, maximum: 600 })),
          capacity: s.optional(s.integer({ minimum: 1, maximum: 120 })),
        }),
        run: (settings) => this.configure(settings),
      }),
      operation({
        id: "trace.frames",
        summary:
          "Read recent frame CPU, optional GPU timestamps and memory peaks. Set after to page forward from a sequence",
        permission: "debug",
        input: s.object({
          after: s.optional(s.integer({ minimum: 0 })),
          limit: s.optional(s.integer({ minimum: 1, maximum: 32 })),
        }),
        run: (args) => this.frames(args),
      }),
      operation({
        id: "trace.frame",
        summary:
          "Read systems, draws, CPU encoding and optional GPU pass durations. Retry the same sequence for pending GPU results. Expired frames return null",
        permission: "debug",
        input: s.object({ sequence: s.integer({ minimum: 1 }) }),
        run: ({ sequence }) => {
          const item = this.#frames[this.#slot(sequence)];
          return item?.summary.sequence === sequence ? item : null;
        },
      }),
    ];
  }
}
export type TracePage = ReturnType<FrameTrace["frames"]>;
