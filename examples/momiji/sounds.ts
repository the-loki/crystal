import type { Engine } from "@crystal/engine";
import { soundscape, transient } from "@crystal/example-sound";
import { cues, period } from "./festival.ts";
import { padding } from "./layout.ts";
import { type Input, kindled, type Progress } from "./play.ts";

function box() {
  const { pad } = padding(innerWidth, innerHeight);
  return { x: innerWidth - pad - 144, y: pad, size: 42 };
}

export function sounds(engine: Engine<Input>, status: () => Progress) {
  return soundscape(engine, {
    button: { box, ink: "#fff3db", rim: "#f3ce909c", glass: "#0a151de0" },
    clips: {
      breeze: { kind: "wind", seed: 405, seconds: 6.1 },
      leaves: { kind: "wave", seed: 19, seconds: 0.75 },
      flame: transient(
        171,
        { length: 0.22, from: 181, to: 86, noise: 1.28, ring: 0.34, cutoff: 1460 },
        { offset: 0.024, length: 0.82, from: 980, to: 966, ring: 0.31, noise: 0.07 },
        { offset: 0.032, length: 0.39, from: 2250, to: 2260, ring: 0.084, noise: 0.05 },
      ),
      shell: transient(
        572,
        { length: 0.57, from: 188, to: 47, noise: 2.1, ring: 0.84, cutoff: 1520 },
        { offset: 0.032, length: 1.24, from: 66, to: 39, noise: 3.8, ring: 0.31, cutoff: 470 },
        ...Array.from({ length: 19 }, (_, i) => ({
          offset: 0.084 + 0.038 * i + 0.015 * Math.sin(i * 2.1),
          length: 0.06 + i * 0.006,
          from: 0,
          to: 0,
          noise: 0.6 - i * 0.025,
        })),
      ),
    },
    ambience: "breeze",
    run({ events, inputs, dt }, play) {
      const s = status();
      for (const input of inputs) {
        if (input.type === "focus")
          play({
            clip: "leaves",
            volume: 0.39,
            rate: 0.76 + 0.15 * input.site,
            pan: (input.site - 1) * 0.46,
          });
        if (input.type === "hold" && input.active && s.held)
          play({ clip: "leaves", volume: 0.55, rate: 0.75 / s.target });
      }
      for (const { value } of events.read(kindled))
        play({ clip: "flame", volume: 0.85, pan: (value.site - 1) * 0.5 });
      if (!s.won || !s.night) return;
      for (const [at, , , wide] of cues) {
        const age = s.festival - at - 0.085;
        if (age < 0 || age % period >= dt) continue;
        play({
          clip: "shell",
          pan: (wide[0] - 0.5) * 1.5,
          volume: 0.26 + wide[2] * 2.8,
          rate: 1.38 - wide[2] * 4.1,
        });
      }
    },
  });
}
