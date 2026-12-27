import { type Agent, Catalog, type Operation, type Permission } from "@crystal/agent";
import {
  Game,
  type GameOptions,
  type Optional,
  type Plugin,
  type RecordingOptions,
  type Tape,
} from "@crystal/core";
import {
  type GPUFrame,
  openGPU,
  type PixelRegion,
  pixelLayout,
  readPixels,
  type Surface,
} from "@crystal/gpu";
import { Memory, type MemoryOptions } from "@crystal/resources";
import { controls } from "./operations.ts";
import { preview } from "./preview.ts";
import { type FrameSource, FrameTrace } from "./trace.ts";

export {
  type Agent,
  inputCommand,
  inspectComponent,
  type Operation,
  operation,
  type Permission,
  schema,
} from "@crystal/agent";
export * from "@crystal/core";
export { timedPass } from "@crystal/graph";
export * from "@crystal/resources";
export { type ReplayTape, replayOperations } from "./replay.ts";
export type { FrameSource, TraceFrame, TracePage } from "./trace.ts";
export interface EngineOptions extends GameOptions {
  memory?: MemoryOptions;
  gpuTiming?: boolean;
}

export interface Frame extends GPUFrame {
  tick: number;
  time: number;
  alpha: number;
}

export interface Module<Input = never> extends Plugin<Input> {
  draw?(frame: Frame): void;
  operations?: readonly Operation[];
}

export async function createEngine<Input = never>(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  options: EngineOptions = {},
) {
  const game = new Game<Input>(options);
  const memory = new Memory(options.memory);
  const surface = await openGPU(canvas, {
    powerPreference: "high-performance",
    gpuTiming: options.gpuTiming ?? false,
  });
  return new Engine(game, surface, memory);
}

export class Engine<Input = never> {
  readonly surface: Surface;
  readonly resources: Memory;
  #game: Game<Input>;
  #catalog = new Catalog();
  #trace: FrameTrace;
  #draws = new Map<string, (frame: Frame) => void>();
  #unregister: () => void;
  #tail: Promise<void> = Promise.resolve();
  #raf = 0;
  #previous = 0;
  #alpha = 0;
  #dropped = 0;
  #generation = 0;
  #failure = "";
  #disposal: Optional<Promise<void>>;

  constructor(game: Game<Input>, surface: Surface, memory = new Memory()) {
    this.resources = memory;
    surface.device.lost.then(() => memory.close());
    this.#game = game;
    this.#game.paused = true;
    this.surface = surface;
    this.#trace = new FrameTrace(surface, memory);
    this.#unregister = this.#catalog.install([
      ...controls(this, () => this.#catalog.history()),
      ...this.#trace.operations(),
    ]);
  }

  get world() {
    return this.#game.world;
  }
  get tick() {
    return this.#game.tick;
  }
  get hz() {
    return this.#game.hz;
  }

  record(options?: RecordingOptions<Input>) {
    this.#active();
    if (!this.#game.paused) throw Error("Pause before recording");
    return this.#game.record(options);
  }

  replay(tape: Tape<Input>) {
    return this.#replay(tape, false);
  }

  loadReplay(tape: Tape<Input>) {
    return this.#replay(tape, true);
  }

  #replay(tape: Tape<Input>, load: boolean) {
    this.#active();
    const snapshot = structuredClone(tape);
    return this.#queue(async () => {
      if (!this.#game.paused) throw Error("Pause before replay");
      if (load) this.#game.loadReplay(snapshot);
      else await this.#game.replay(snapshot, this.#trace.current?.system);
      this.#alpha = 0;
      this.surface.frame(this.#draw);
      return this.#game.inspect();
    }, "replay");
  }

  connect(grants: readonly Permission[] = []): Agent {
    const agent = this.#catalog.connect(grants);
    return {
      ...agent,
      invoke: async (id, args, revision) => {
        await this.#tail;
        return agent.invoke(id, args, revision);
      },
    };
  }

  use(module: Module<Input>) {
    this.#active();
    const unload = this.#catalog.install(module.operations ?? [], () => {
      this.#game.use({
        name: module.name,
        systems: module.systems,
        requires: module.requires ?? [],
        dispose: () => {
          unload();
          this.#draws.delete(module.name);
          return module.dispose?.();
        },
      });
    });
    if (module.draw) this.#draws.set(module.name, module.draw.bind(module));
    return this;
  }

  unuse(name: string) {
    return this.#queue(() => this.#game.unuse(name));
  }

  send(input: Input) {
    this.#active();
    return { queued: this.#game.send(input) };
  }

  #draw = (frame: GPUFrame) => {
    this.resources.advance();
    const current = { ...frame, tick: this.tick, time: this.tick / this.hz, alpha: this.#alpha };
    const sample = this.#trace.current;
    if (!sample) {
      for (const draw of this.#draws.values()) draw(current);
    } else {
      sample.begin(frame);
      for (const [plugin, draw] of this.#draws) sample.draw(plugin, draw, current);
      sample.end();
    }
  };

  #active() {
    if (this.#disposal) throw Error("Engine is disposed");
  }

  inspect() {
    return { ...this.#game.inspect(), dropped: this.#dropped, lastError: this.#failure };
  }

  resize(width: number, height: number, ratio = 1) {
    this.#active();
    this.surface.resize(width, height, ratio);
  }

  render() {
    return this.#queue(() => {
      this.surface.frame(this.#draw);
    }, "render");
  }

  start() {
    this.#active();
    if (!this.#game.paused) return;
    this.#game.paused = false;
    this.#previous = 0;
    this.#schedule(++this.#generation);
  }

  #schedule(generation: number) {
    this.#raf = requestAnimationFrame((now) => {
      if (generation !== this.#generation) return;
      const seconds = this.#previous ? Math.max(0, now - this.#previous) / 1000 : 0;
      this.#previous = now;
      this.#queue(async () => {
        const { alpha, dropped } = await this.#game.advance(seconds, this.#trace.current?.system);
        this.#alpha = alpha;
        this.#dropped += dropped;
        this.surface.frame(this.#draw);
      }, "clock").then(
        () => {
          if (generation === this.#generation && !this.#game.paused) this.#schedule(generation);
        },
        () => this.#stop(),
      );
    });
  }

  #stop() {
    this.#game.paused = true;
    this.#generation++;
    if (this.#raf) cancelAnimationFrame(this.#raf);
    this.#raf = 0;
  }

  async pause() {
    this.#stop();
    await this.#tail;
    return this.inspect();
  }

  #queue<T>(run: () => T | Promise<T>, source?: FrameSource) {
    this.#active();
    const result = this.#tail.then<T>(
      source && this.#trace.enabled ? () => this.#trace.measure(source, this, run) : run,
    );
    this.#tail = result.then(
      () => {},
      (error: unknown) => {
        this.#failure = String(error).slice(0, 512);
      },
    );
    return result;
  }

  async #advance(count: number) {
    await this.#game.step(count, this.#trace.current?.system);
    this.#alpha = 0;
  }

  stepPreview(count = 1, maxWidth?: number, maxHeight?: number) {
    this.#stop();
    const replaying = this.#game.replaying;
    return this.#queue(async () => {
      if (replaying && !this.#game.replaying) throw Error("The queued replay has already finished");
      const picture = await preview(
        this.surface,
        this.#draw,
        this.resources,
        maxWidth,
        maxHeight,
        () => this.#advance(count),
      );
      return { ...picture, tick: this.tick, frame: this.surface.inspect().frame };
    }, "step");
  }

  step(count = 1) {
    this.#stop();
    const replaying = this.#game.replaying;
    return this.#queue(async () => {
      // A previous queued step may already have completed this tape.
      if (replaying && !this.#game.replaying) return this.#game.inspect();
      await this.#advance(count);
      this.surface.frame(this.#draw);
      return this.#game.inspect();
    }, "step");
  }

  async #pixels(region: PixelRegion) {
    const { staging, packed } = pixelLayout(region.width, region.height);
    const allocation = this.resources.reserve("Pixel readback", {
      vram: staging,
      ram: packed + staging,
    });
    try {
      const source = this.surface.frame(this.#draw);
      return await readPixels(this.surface.device, source, region);
    } finally {
      allocation.release();
    }
  }

  capture() {
    return this.#queue(() => {
      const { width, height } = this.surface.inspect();
      return this.#pixels({ x: 0, y: 0, width, height });
    }, "capture");
  }

  preview(maxWidth?: number, maxHeight?: number) {
    return this.#queue(
      () => preview(this.surface, this.#draw, this.resources, maxWidth, maxHeight),
      "capture",
    );
  }

  sample(x: number, y: number) {
    return this.#queue(async () => {
      const { width, height } = this.surface.inspect();
      if (
        !Number.isInteger(x) ||
        !Number.isInteger(y) ||
        x < 0 ||
        y < 0 ||
        x >= width ||
        y >= height
      )
        throw RangeError("Sample outside the frame");
      const { data } = await this.#pixels({ x, y, width: 1, height: 1 });
      return { x, y, width, height, rgba: [...data] };
    }, "capture");
  }

  dispose() {
    this.#stop();
    this.#disposal ??= this.#release();
    return this.#disposal;
  }

  async #release() {
    await this.#tail;
    this.#unregister();
    this.#trace.configure();
    try {
      await this.#game.dispose();
    } finally {
      this.resources.close();
      try {
        await this.surface.device.queue.onSubmittedWorkDone();
      } finally {
        this.surface.destroy();
      }
    }
  }
}
