import { audioOperations, type Effect, Mixer, type Sound, sound } from "@crystal/audio";
import type { Engine, Step, System } from "@crystal/engine";
import { type Button, controls } from "./control.ts";

export { transient } from "./transient.ts";

declare global {
  interface Window {
    crystalOfflineMix?: OfflineAudioContext;
    crystalCapture?: boolean;
  }
}

export function showControls() {
  return typeof window !== "undefined" && window === window.top && !window.crystalCapture;
}

interface Soundscape<Input> {
  button: Button;
  clips: Record<string, Effect | AudioBuffer>;
  ambience?: string;
  run(step: Step<Input>, play: (request: Sound) => void): void;
}

export function soundscape<Input>(engine: Engine<Input>, config: Soundscape<Input>) {
  const offline =
    typeof OfflineAudioContext !== "undefined" &&
    window.crystalOfflineMix instanceof OfflineAudioContext
      ? window.crystalOfflineMix
      : undefined;
  const mixer = new Mixer({
    memory: engine.resources,
    volume: 0.75,
    groups: { fx: 1, bed: 0.23 },
    ...(offline && { context: offline }),
  });
  for (const [id, source] of Object.entries(config.clips)) mixer.add(id, source);
  let started = false;
  function start() {
    if (config.ambience && !started) {
      mixer.play(config.ambience, { group: "bed", loop: true, fadeIn: 0.45, priority: 255 });
      started = true;
    }
  }
  if (offline) start();
  const ui = showControls() ? controls(mixer, config.button, start) : undefined;
  const system: System<Input> = {
    phase: "late",
    run(step) {
      if (!offline && mixer.context?.state !== "running") return;
      config.run(step, (request) => step.events.emit(sound, { group: "fx", ...request }));
      mixer.step(step);
    },
  };
  return {
    operations: audioOperations(mixer),
    system,
    visible(show: boolean) {
      ui?.visible(show);
    },
    dispose() {
      ui?.dispose();
      return mixer.dispose();
    },
  };
}
