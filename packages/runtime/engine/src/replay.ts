import { operation, type Schema, schema as s, validate } from "@crystal/agent";
import type { Optional, Tape } from "@crystal/core";
import type { Engine } from "./index.ts";

export type ReplayTape<Input> = Tape<Input> & { scene: string };

const maxInputs = 1024;
const maxBytes = 128 * 1024;
const maxSeed = 0xffffffff;
const empty = s.object({});

function format<Input>(scene: string, input: Schema<Input>, maxTicks: number) {
  const event = s.object({
    tick: s.integer({ minimum: 1, maximum: maxTicks }),
    inputs: s.array(input, { minItems: 1, maxItems: maxInputs }),
  });
  return s.object({
    scene: s.enum([scene]),
    hz: s.integer({ minimum: 1 }),
    seed: s.integer({ minimum: 0, maximum: maxSeed }),
    plugins: s.array(s.string({ minLength: 1, maxLength: 128 }), { maxItems: 128 }),
    events: s.array(event, { maxItems: maxInputs }),
    endTick: s.integer({ minimum: 0, maximum: maxTicks }),
    truncated: s.optional(s.boolean()),
  });
}

function bytes(value: unknown) {
  return new TextEncoder().encode(JSON.stringify(value)).byteLength;
}

export function replayOperations<Input>(
  engine: Engine<Input>,
  options: { scene: string; input: Schema<NoInfer<Input>>; maxTicks?: number },
) {
  const { scene, input, maxTicks = 3600 } = structuredClone(options);
  if (!scene.trim() || scene.length > 128) throw RangeError("Invalid replay scene identifier");
  if (!Number.isSafeInteger(maxTicks) || maxTicks < 1 || maxTicks > 36_000)
    throw RangeError("Replay maxTicks must be an integer from 1 to 36000");
  const contract = format(scene, input, maxTicks);
  let finish: Optional<() => Tape<Input>>;
  function start() {
    const { hz, plugins } = engine.inspect();
    const header = {
      scene,
      hz,
      seed: maxSeed,
      plugins,
      events: [],
      endTick: maxTicks,
      truncated: true,
    };
    if (validate(contract, header)) throw Error("Plugin names or count exceed the recording limit");
    // Reserve the widest possible metadata so the resulting file always fits.
    let remaining = maxBytes - bytes(header);
    finish = engine.record({
      maxTicks,
      maxInputs,
      accept(inputs) {
        if (inputs.some((item) => validate(input, item))) return false;
        remaining -= bytes({ tick: maxTicks, inputs }) + 1;
        return remaining >= 0;
      },
    });
    return { scene, maxTicks, maxInputs, maxBytes };
  }
  return [
    operation({
      id: "replay.start",
      summary:
        "Record approved player and agent inputs from tick zero in a fresh paused scene. Call replay.finish to export.",
      permission: "write",
      input: empty,
      run: start,
    }),
    operation({
      id: "replay.finish",
      summary:
        "Stop recording and return the tape. A truncated tape contains the valid prefix only.",
      permission: "write",
      input: empty,
      run() {
        if (!finish) throw Error("No active recording");
        const tape = finish();
        finish = undefined;
        return { scene, ...tape };
      },
    }),
    operation({
      id: "replay.play",
      summary:
        "Play a checked tape in a fresh paused scene. Default renders the final frame. Use mode 'load' to follow with game.step or game.resume until endTick.",
      permission: "write",
      input: s.object({ tape: contract, mode: s.optional(s.enum(["load"])) }),
      run({ tape, mode }) {
        const count = tape.events.reduce((n, e) => n + e.inputs.length, 0);
        if (count > maxInputs || bytes(tape) > maxBytes)
          throw RangeError("Replay exceeds input or byte limit");
        return mode === "load" ? engine.loadReplay(tape) : engine.replay(tape);
      },
    }),
  ];
}
