import { EventBatch, type StepEvents } from "./events.ts";
import {
  type RecordingOptions,
  randomStream,
  type Tape,
  type TapeEvent,
  validateTape,
} from "./tape.ts";
import type { Optional } from "./types.ts";
import { World } from "./world.ts";

const phases = ["input", "update", "physics", "late"] as const;
export type Phase = (typeof phases)[number];

export interface Step<Input> {
  readonly world: World;
  readonly events: StepEvents;
  readonly random: () => number;
  readonly tick: number;
  readonly dt: number;
  readonly inputs: readonly Input[];
}

export interface System<Input> {
  readonly phase: Phase;
  run(step: Step<Input>): void | Promise<void>;
}

export interface SystemTiming {
  tick: number;
  plugin: string;
  phase: Phase;
  index: number;
  events: number;
  wallMs: number;
  awaited: boolean;
  failed: boolean;
}

type Trace = (timing: SystemTiming) => void;
type Cursor<Input> = { events: TapeEvent<Input>[]; next: number };

export interface Plugin<Input = never> {
  readonly name: string;
  readonly systems: readonly System<Input>[];
  readonly requires?: readonly string[];
  dispose?(): void | Promise<void>;
}

export interface GameOptions {
  seed?: number;
  hz?: number;
  maxSteps?: number;
}

function count(value: number, label: string) {
  if (!Number.isSafeInteger(value) || value < 1)
    throw RangeError(`${label} must be a positive integer`);
  return value;
}

export class Game<Input = never> {
  readonly world = new World();
  readonly hz: number;
  readonly maxSteps: number;
  paused = false;
  readonly seed: number;
  #random: () => number;
  #recording: Optional<(inputs: Input[]) => Optional<(completed: boolean) => void>>;
  #playback: Optional<Cursor<Input>>;
  #replayEnd = -1;
  #tick = 0;
  #started = false;
  #lastEvents: { name: string; count: number }[] = [];
  #running: "idle" | "step" | "replay" = "idle";
  #unloading: Optional<Promise<void>>;
  #disposal: Optional<Promise<void>>;
  #plugins = new Map<string, Plugin<Input>>();
  #fraction = 0;
  #pending: Input[] = [];
  #systems: { plugin: string; index: number; system: System<Input> }[] = [];

  constructor(options: GameOptions = {}) {
    this.seed = options.seed ?? 1;
    this.#random = randomStream(this.seed);
    this.hz = count(options.hz ?? 60, "hz");
    this.maxSteps = count(options.maxSteps ?? 5, "maxSteps");
  }

  get tick() {
    return this.#tick;
  }

  get replaying() {
    return this.#playback !== undefined;
  }

  #ready() {
    if (this.#disposal) throw Error("Game is disposed");
    if (this.#unloading) throw Error("A plugin unload is still pending");
    if (this.#running !== "idle")
      throw Error("Cannot change schedule or enter another step during a step");
  }

  #schedule() {
    this.#systems = [...this.#plugins.values()].flatMap((p) =>
      p.systems.map((system, index) => ({ plugin: p.name, index, system })),
    );
    this.#systems.sort((a, b) => phases.indexOf(a.system.phase) - phases.indexOf(b.system.phase));
  }

  #editable() {
    this.#ready();
    if (this.#recording) throw Error("Cannot change plugins while recording");
    if (this.#playback) throw Error("Cannot change plugins during replay");
  }

  use(plugin: Plugin<Input>) {
    this.#editable();
    if (!plugin.name || this.#plugins.has(plugin.name))
      throw Error(`Invalid or duplicate plugin: ${plugin.name}`);
    for (const name of plugin.requires ?? []) {
      if (!this.#plugins.has(name)) throw Error(`${plugin.name} requires ${name}`);
    }
    this.#plugins.set(plugin.name, plugin);
    this.#schedule();
    return this;
  }

  async unuse(name: string) {
    this.#editable();
    for (const plugin of this.#plugins.values()) {
      if (plugin.requires?.includes(name)) throw Error(`${plugin.name} requires ${name}`);
    }
    const plugin = this.#plugins.get(name);
    if (!plugin) return false;
    this.#plugins.delete(name);
    this.#schedule();
    this.#unloading = Promise.resolve().then(() => plugin.dispose?.());
    try {
      await this.#unloading;
      return true;
    } finally {
      this.#unloading = undefined;
    }
  }

  async dispose() {
    if (this.#disposal) return this.#disposal;
    const pending = this.#unloading;
    if (!pending) this.#ready();
    this.#disposal = Promise.resolve().then(() => this.#release(pending));
    return this.#disposal;
  }

  async #release(pending: Optional<Promise<void>>) {
    const errors: unknown[] = [];
    if (pending) await pending.catch((error) => errors.push(error));
    for (const plugin of [...this.#plugins.values()].reverse()) {
      try {
        await plugin.dispose?.();
      } catch (error) {
        errors.push(error);
      }
    }
    this.world.clear();
    this.#plugins.clear();
    this.#systems = [];
    this.#pending = [];
    this.#recording = undefined;
    this.#playback = undefined;
    this.#replayEnd = -1;
    if (errors.length) throw new AggregateError(errors, "Plugin cleanup failed");
  }

  inspect() {
    return {
      tick: this.#tick,
      hz: this.hz,
      paused: this.paused,
      plugins: [...this.#plugins.keys()],
      pending: this.#pending.length,
      ...(this.#tick <= this.#replayEnd && {
        replay: { active: this.replaying, endTick: this.#replayEnd },
      }),
      events: this.#lastEvents.map((item) => ({ ...item })),
    };
  }

  send(input: Input) {
    if (this.#disposal) throw Error("Game is disposed");
    if (this.#playback) return false;
    if (this.#running === "replay") throw Error("Cannot send live input during replay");
    this.#pending.push(structuredClone(input));
    return true;
  }

  #fresh() {
    this.#ready();
    if (this.#started || this.#pending.length || this.#recording || this.#playback)
      throw Error("A fresh game is required");
  }

  record({
    maxTicks = 36_000,
    maxInputs = 16_384,
    accept,
  }: RecordingOptions<Input> = {}): () => Tape<Input> {
    this.#fresh();
    count(maxTicks, "maxTicks");
    let remaining = count(maxInputs, "maxInputs");
    const tape: Tape<Input> = {
      seed: this.seed,
      hz: this.hz,
      plugins: [...this.#plugins.keys()],
      events: [],
      endTick: 0,
    };
    function allowed(batch: Input[]) {
      try {
        return !accept || accept(batch) === true;
      } catch {
        return false;
      }
    }
    // Copy before systems run, but publish only after the entire tick succeeds.
    const prepare = (inputs: Input[]) => {
      if (tape.truncated) return;
      const tick = this.#tick + 1;
      const overflow = tick > maxTicks || inputs.length > remaining;
      const batch = !overflow && inputs.length ? structuredClone(inputs) : undefined;
      return (completed: boolean) => {
        if (!completed || overflow || (batch && !allowed(batch))) {
          tape.truncated = true;
          return;
        }
        tape.endTick = tick;
        if (batch) {
          tape.events.push({ tick, inputs: batch });
          remaining -= batch.length;
        }
      };
    };
    this.#recording = prepare;
    return () => {
      this.#ready();
      if (this.#recording !== prepare) throw Error("Recording stopped");
      this.#recording = undefined;
      return tape;
    };
  }

  #cursor(tape: Tape<Input>) {
    this.#fresh();
    validateTape(tape, this.hz, this.seed, [...this.#plugins.keys()]);
    return { events: structuredClone(tape.events), next: 0 };
  }

  loadReplay(tape: Tape<Input>) {
    const cursor = this.#cursor(tape);
    this.#playback = tape.endTick ? cursor : undefined;
    this.#replayEnd = tape.endTick;
    this.#fraction = 0;
    this.paused = true;
  }

  async replay(tape: Tape<Input>, trace?: Trace) {
    return this.#simulate(tape.endTick, trace, this.#cursor(tape));
  }

  async step(times = 1, trace?: Trace) {
    this.#ready();
    count(times, "steps");
    return this.#simulate(this.#limit(times), trace, this.#playback);
  }

  #limit(steps: number) {
    return this.#playback ? Math.min(steps, this.#replayEnd - this.#tick) : steps;
  }

  async #simulate(times: number, trace?: Trace, replay?: Cursor<Input>) {
    this.#running = replay ? "replay" : "step";
    if (times) this.#started = true;
    try {
      for (let i = 0; i < times; i++) {
        if (replay?.events[replay.next]?.tick === this.#tick + 1)
          this.#pending = replay.events[replay.next++].inputs;
        const commit = this.#recording?.(this.#pending);
        const events = new EventBatch(this.#tick + 1);
        const frame = {
          events,
          world: this.world,
          random: this.#random,
          tick: this.#tick + 1,
          dt: 1 / this.hz,
          inputs: this.#pending,
        };
        this.#pending = [];
        try {
          if (!trace) {
            for (const { system } of this.#systems) {
              const job = system.run(frame);
              if (job) await job;
            }
          } else {
            for (const { plugin, index, system } of this.#systems) {
              const before = events.count;
              const start = performance.now();
              let awaited = false,
                failed = true;
              try {
                const job = system.run(frame);
                if (job) {
                  awaited = true;
                  await job;
                }
                failed = false;
              } finally {
                trace({
                  wallMs: performance.now() - start,
                  tick: frame.tick,
                  plugin,
                  phase: system.phase,
                  index,
                  events: events.count - before,
                  awaited,
                  failed,
                });
              }
            }
          }
        } catch (error) {
          events.close();
          commit?.(false);
          throw error;
        }
        this.#tick = frame.tick;
        this.#lastEvents = events.close();
        commit?.(true);
      }
      if (this.#playback && this.#tick === this.#replayEnd) {
        this.#playback = undefined;
        this.#fraction = 0;
        this.paused = true;
      }
    } catch (error) {
      this.#playback = undefined;
      this.#replayEnd = -1;
      this.paused = true;
      throw error;
    } finally {
      this.#running = "idle";
    }
  }

  async advance(seconds: number, trace?: Trace) {
    this.#ready();
    const elapsed = seconds * this.hz;
    if (!Number.isFinite(elapsed) || elapsed < 0 || elapsed > Number.MAX_SAFE_INTEGER)
      throw RangeError("Invalid elapsed seconds");
    if (this.paused) return { steps: 0, alpha: this.#fraction, dropped: 0 };
    const total = this.#fraction + elapsed;
    const whole = Math.floor(total + 1e-10);
    this.#fraction = Math.max(0, total - whole);
    const requested = this.#limit(whole);
    const steps = Math.min(requested, this.maxSteps);
    if (steps) await this.step(steps, trace);
    return { steps, alpha: this.#fraction, dropped: requested - steps };
  }
}
