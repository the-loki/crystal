export interface TapeEvent<Input> {
  tick: number;
  inputs: Input[];
}

export interface Tape<Input> {
  hz: number;
  seed: number;
  plugins: string[];
  events: TapeEvent<Input>[];
  endTick: number;
  truncated?: boolean;
}

export interface RecordingOptions<Input> {
  maxTicks?: number;
  maxInputs?: number;
  accept?(inputs: readonly Input[]): boolean;
}

export function validateTape<T>(tape: Tape<T>, hz: number, seed: number, plugins: string[]) {
  if (tape.seed !== seed || tape.hz !== hz) throw Error("Incompatible seed or simulation rate");
  if (JSON.stringify(tape.plugins) !== JSON.stringify(plugins))
    throw Error("Different plugin order");
  if (!Number.isSafeInteger(tape.endTick) || tape.endTick < 0) throw Error("Invalid last tick");
  let previous = 0;
  for (const event of tape.events) {
    if (
      !Number.isSafeInteger(event.tick) ||
      event.tick <= previous ||
      event.tick > tape.endTick ||
      !Array.isArray(event.inputs)
    ) {
      throw Error("Invalid input tick");
    }
    previous = event.tick;
  }
}

export function randomStream(seed: number) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)
    throw RangeError("Expected a uint32 seed");
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
