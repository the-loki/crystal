import type { Mixer } from "@crystal/audio";
import type { Optional, World } from "@crystal/core";
import type { Engine } from "@crystal/engine";
import { soundscape } from "@crystal/example-sound";
import { clips } from "./clips.ts";
import { createMix, type Layer, type WardMix } from "./mix.ts";

export { type CueKind, chime, type WardMix } from "./mix.ts";

const button = {
  ink: "#f9da9b",
  glass: "#031d20e8",
  rim: "#e2ba70ac",
  shortcutWhenHidden: true,
  box() {
    const size = innerWidth < 640 ? 38 : 42;
    return { x: innerWidth - size - 16, y: 16, size };
  },
};
function group(layer: Layer) {
  if (layer === "rain" || layer === "falls") return "weather";
  return layer === "pulse" ? "fx" : "music";
}
interface SoundLayer {
  id: number;
  volume: number;
  rate: number;
}
function stems() {
  const active = new Map<Layer, SoundLayer>();
  let mixer: Optional<Mixer>,
    paused = false;
  const gain = (id: Layer, volume: number) =>
    paused && id !== "rain" && id !== "falls" && id !== "temple" ? 0 : volume;
  return {
    levels(hub: Mixer, at: number) {
      if (!mixer && hub.context && "startRendering" in hub.context) paused = false;
      mixer = hub;
      return (id: Layer, volume: number, seconds: number, rate = 1) => {
        const voice = active.get(id);
        const level = gain(id, volume);
        if (!voice) {
          const handle = hub.play(id, {
            loop: true,
            at,
            volume: level,
            rate,
            fadeIn: 0.39,
            group: group(id),
            priority: 244,
          });
          if (handle !== undefined) active.set(id, { id: handle, volume, rate });
        } else if (
          Math.abs(volume - voice.volume) > 0.0008 ||
          Math.abs(rate - voice.rate) > 0.001
        ) {
          hub.modulate(voice.id, { volume: level, rate }, seconds, at);
          voice.volume = volume;
          voice.rate = rate;
        }
      };
    },
    pause(value: boolean) {
      if (value === paused || (mixer?.context && "startRendering" in mixer.context)) return;
      paused = value;
      for (const [name, voice] of active)
        mixer?.modulate(voice.id, { volume: gain(name, voice.volume) }, 0.25);
    },
  };
}

export function createWardAudio<Input>(engine: Engine<Input>, state: (world: World) => WardMix) {
  const drive = createMix(),
    layers = stems();
  const audio = soundscape(engine, {
    button,
    clips: clips(engine.resources),
    groups: { music: 1, weather: 1 },
    run(step, play, mixer, at) {
      drive(step, state(step.world), play, layers.levels(mixer, at));
    },
  });
  return {
    name: "veilward.audio",
    systems: [audio.system],
    operations: audio.operations,
    visible: audio.visible,
    paused: layers.pause,
    dispose: audio.dispose,
  };
}
