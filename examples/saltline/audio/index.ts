import type { Mixer } from "@crystal/audio";
import type { Engine, Optional } from "@crystal/engine";
import { soundscape } from "@crystal/example-sound";
import type { RaceInput } from "../field.ts";
import { clips } from "./clips.ts";
import { createDirector, type Layer } from "./mix.ts";

const button = {
  ink: "#eeff91",
  glass: "#0b1739e8",
  rim: "#d9e4ff66",
  shortcutWhenHidden: true,
  box() {
    const size = innerWidth < 640 ? 38 : 42;
    return { x: innerWidth - size - 16, y: 16, size };
  },
};

type Voice = { id: number; volume: number; rate: number; pan: number };
function group(layer: Layer) {
  switch (layer) {
    case "score":
    case "drums":
      return "music";
    case "wind":
    case "surf":
    case "road":
      return "coast";
    case "rpm":
    case "idle":
    case "jet":
    case "rubber":
      return "engine";
    default:
      return "rivals";
  }
}

function bus() {
  const voices = new Map<Layer, Voice>();
  let active: Optional<Mixer>,
    paused = false;
  function gain(layer: Layer, volume: number) {
    return paused && layer !== "score" && layer !== "surf" ? 0 : volume;
  }
  return {
    mix(mixer: Mixer, at: number) {
      if (!active && mixer.context && "startRendering" in mixer.context) paused = false;
      active = mixer;
      return (layer: Layer, volume: number, rate = 1, pan = 0) => {
        const voice = voices.get(layer);
        const level = gain(layer, volume);
        if (!voice) {
          const rival = layer.startsWith("rival");
          const id = mixer.play(rival ? "rpm" : layer, {
            loop: true,
            group: group(layer),
            volume: level,
            rate,
            priority: 220,
            at,
            fadeIn: 0.13,
            ...(rival && { pan }),
          });
          if (id !== undefined) voices.set(layer, { id, volume, rate, pan });
          return;
        }
        if (!volume && !voice.volume) return;
        if (Math.abs(voice.pan - pan) > 0.008) {
          mixer.move(voice.id, pan, at);
          voice.pan = pan;
        }
        if (Math.abs(voice.volume - volume) < 0.0005 && Math.abs(voice.rate - rate) < 0.001) return;
        mixer.modulate(voice.id, { volume: level, rate }, 0.064, at);
        voice.volume = volume;
        voice.rate = rate;
      };
    },
    pause(value: boolean) {
      if (active?.context && "startRendering" in active.context) return;
      if (value === paused) return;
      paused = value;
      for (const [layer, voice] of voices)
        active?.modulate(voice.id, { volume: gain(layer, voice.volume) }, 0.15);
    },
  };
}

export function createRaceAudio(engine: Engine<RaceInput>) {
  const director = createDirector(),
    loops = bus();
  const sound = soundscape(engine, {
    button,
    clips: clips(engine.resources),
    groups: { music: 1, coast: 1, engine: 1, rivals: 1 },
    run(step, play, mixer, at) {
      director(step, play, loops.mix(mixer, at));
    },
  });
  return {
    name: "saltline.audio",
    systems: [sound.system],
    operations: sound.operations,
    visible: sound.visible,
    paused: loops.pause,
    dispose: sound.dispose,
  };
}
