import type { Operation } from "@crystal/agent";
import type { Plugin } from "@crystal/core";
import type { Mixer } from "./mixer.ts";
import { audioOperations } from "./operations.ts";

export { type Effect, fillEffect } from "./effects.ts";
export { Mixer, type MixerOptions, type Playback, type Sound, sound } from "./mixer.ts";
export type { Listener, Placement, Point } from "./spatial.ts";
export { audioOperations };

export function audioPlugin<Input>(mixer: Mixer): Plugin<Input> & { operations: Operation[] } {
  return {
    name: "audio",
    operations: audioOperations(mixer),
    systems: [{ phase: "late", run: (step) => mixer.step(step) }],
    dispose: () => mixer.dispose(),
  };
}
