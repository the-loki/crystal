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
  groups?: Readonly<Record<string, number>>;
  run(step: Step<Input>, play: (request: Sound) => void, mixer: Mixer, time: number): void;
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
    groups: { fx: 1, bed: 0.23, ...config.groups },
    ...(offline && { context: offline }),
  });

  const { ambience, run } = config;
  let started = false;
  function start() {
    if (ambience && !started) {
      mixer.play(ambience, { group: "bed", loop: true, fadeIn: 0.45, priority: 255 });
      started = true;
    }
  }
  try {
    for (const [id, source] of Object.entries(config.clips)) mixer.add(id, source);
    if (offline) start();
  } catch (error) {
    void mixer.dispose();
    throw error;
  }
  const ui = showControls() ? controls(mixer, config.button, start) : undefined;
  const system: System<Input> = {
    phase: "late",
    run(step) {
      if (!offline && mixer.context?.state !== "running") return;
      run(
        step,
        (request) => step.events.emit(sound, { group: "fx", ...request }),
        mixer,
        mixer.time(step),
      );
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
