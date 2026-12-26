import type { Engine } from "@crystal/engine";
import { soundscape, transient } from "@crystal/example-sound";
import { soundButton } from "./hud.ts";
import { arena, collected, dashed, hit, type Input } from "./play.ts";
import { viewport } from "./view.ts";

export function sounds(engine: Engine<Input>) {
  return soundscape(engine, {
    button: {
      box: () => soundButton(viewport(innerWidth, innerHeight)),
      ink: "#dafffa",
      rim: "#94e9ddba",
      glass: "#063c54d9",
    },
    clips: {
      current: transient(
        391,
        ...Array.from({ length: 27 }, (_, i) => ({
          offset: i * 0.16 + 0.034 * Math.sin(i * 5.53),
          length: 1.23,
          from: 0,
          to: 0,
          noise: 1.35 + 0.53 * Math.sin(i * 0.41),
          cutoff: 263 + 104 * Math.cos(i * 2.13),
          attack: 0.133,
        })),
      ),
      jet: { kind: "wave", seed: 79, seconds: 0.41 },
      sting: transient(5, { length: 0.41, from: 395, to: 66, noise: 0.8, cutoff: 920 }),
      bubble: transient(
        8,
        { length: 0.126, from: 312, to: 702, noise: 0.17, cutoff: 800 },
        { length: 0.19, offset: 0.056, from: 503, to: 1055, ring: 0.42, noise: 0.12 },
        { length: 0.124, offset: 0.129, from: 901, to: 1400, ring: 0.16, noise: 0.06 },
      ),
    },
    ambience: "current",
    run({ events }, play) {
      const pan = (x: number) => 1.42 * (x / arena.width - 0.5);
      for (const { value } of events.read(dashed))
        play({ clip: "jet", volume: 0.89, pan: pan(value.x) });
      for (const { value } of events.read(hit))
        play({ clip: "sting", volume: 0.93, pan: pan(value.x) });
      for (const { value } of events.read(collected))
        play({
          clip: "bubble",
          volume: 0.73,
          pan: pan(value.x),
          rate: 0.86 + (value.y / arena.height) * 0.32,
        });
    },
  });
}
