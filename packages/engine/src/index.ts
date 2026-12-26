import { type Agent, Catalog, type Operation, type Permission } from "@crystal/agent";
import { Game, type GameOptions, type Optional, type Plugin } from "@crystal/core";
import { type GPUFrame, openGPU, type Surface } from "@crystal/gpu";
import { Memory, type MemoryOptions } from "@crystal/resources";
import { controls } from "./operations.ts";

export { type Agent, type Operation, operation, type Permission, schema } from "@crystal/agent";
export * from "@crystal/core";
export * from "@crystal/resources";
export interface EngineOptions extends GameOptions {
  memory?: MemoryOptions;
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
  const surface = await openGPU(canvas);
  return new Engine(game, surface, memory);
}

export class Engine<Input = never> {
  readonly surface: Surface;
  readonly resources: Memory;
  #game: Game<Input>;
  #catalog = new Catalog();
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
    this.#unregister = this.#catalog.install(controls(this, () => this.#catalog.history()));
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
    const unload = this.#catalog.install(module.operations ?? []);
    try {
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
    } catch (error) {
      unload();
      throw error;
    }
    if (module.draw) this.#draws.set(module.name, module.draw.bind(module));
    return this;
  }

  unuse(name: string) {
    return this.#queue(() => this.#game.unuse(name));
  }

  send(input: Input) {
    this.#active();
    this.#game.send(input);
    return { queued: true };
  }

  #draw = (frame: GPUFrame) => {
    this.resources.advance();
    const current = { ...frame, tick: this.tick, time: this.tick / this.hz, alpha: this.#alpha };
    for (const draw of this.#draws.values()) draw(current);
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
    return this.#queue(() => this.surface.frame(this.#draw));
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
        const { alpha, dropped } = await this.#game.advance(seconds);
        this.#alpha = alpha;
        this.#dropped += dropped;
        this.surface.frame(this.#draw);
      }).then(
        () => {
          if (generation === this.#generation) this.#schedule(generation);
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

  #queue<T>(run: () => T) {
    this.#active();
    const result = this.#tail.then(run);
    this.#tail = result.then(
      () => {},
      (error: unknown) => {
        this.#failure = String(error).slice(0, 512);
      },
    );
    return result;
  }

  step(count = 1) {
    this.#stop();
    return this.#queue(async () => {
      await this.#game.step(count);
      this.#alpha = 0;
      this.surface.frame(this.#draw);
      return this.#game.inspect();
    });
  }

  capture() {
    return this.#queue(() => this.surface.capture(this.#draw));
  }

  dispose() {
    this.#stop();
    this.#disposal ??= this.#release();
    return this.#disposal;
  }

  async #release() {
    await this.#tail;
    this.#unregister();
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
