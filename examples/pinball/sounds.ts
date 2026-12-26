import type { Engine } from "@crystal/engine";
import { soundscape, transient } from "@crystal/example-sound";
import { collision, pose } from "@crystal/physics";
import { type Input, round, sound } from "./game.ts";
import { ball } from "./table.ts";

const volumes = {
  launch: 0.89,
  flipper: 0.8,
  drum: 0.85,
  sling: 0.66,
  gate: 0.57,
  lantern: 0.62,
  win: 0.81,
  drain: 0.72,
};
function box() {
  const w = innerWidth,
    h = innerHeight;
  if (w / h < 1.15) return { x: w - 122, y: 7, size: 40 };
  return h < 486 || w < 700 ? { x: w - 48, y: 8, size: 36 } : { x: w - 78, y: 24, size: 42 };
}

export function sounds(engine: Engine<Input>) {
  return soundscape(engine, {
    button: { box, ink: "#ffda98", glass: "#101d26df", rim: "#eec083a6" },
    clips: {
      spring: transient(
        57,
        ...Array.from({ length: 9 }, (_, i) => ({
          offset: 0.038 * i + 0.003 * i * i,
          length: 0.082,
          from: 340 + i * 32,
          to: 138 + i * 18,
          ring: 0.21,
          noise: 0.96,
        })),
      ),
      launch: transient(
        203,
        { length: 0.27, from: 384, to: 87, ring: 0.93, noise: 1.5 },
        { offset: 0.05, length: 0.31, from: 1140, to: 552, ring: 0.18, noise: 0.25 },
      ),
      flipper: transient(
        131,
        { length: 0.072, from: 561, to: 119, noise: 1.68 },
        { offset: 0.025, length: 0.09, from: 282, to: 137, ring: 0.42, noise: 1.18 },
      ),
      drum: transient(
        43,
        { length: 0.35, from: 265, to: 94, ring: 0.97, noise: 0.48, cutoff: 1100 },
        { length: 0.054, from: 1070, to: 288, noise: 0.55, ring: 0.34 },
      ),
      sling: transient(176, { length: 0.14, from: 636, to: 132, noise: 0.63 }),
      gate: transient(
        10,
        { length: 0.067, from: 470, to: 205, ring: 0.64, noise: 1.35 },
        { length: 0.22, from: 1224, to: 1205, ring: 0.39, noise: 0.19 },
        { offset: 0.017, length: 0.31, from: 1982, to: 2111, ring: 0.13, noise: 0.31 },
      ),
      rail: transient(
        301,
        { length: 0.082, from: 530, to: 220, ring: 0.53, noise: 1.21, cutoff: 2400 },
        { offset: 0.015, length: 0.13, from: 1560, to: 1290, ring: 0.21, noise: 0.47 },
      ),
      lantern: transient(
        65,
        { length: 0.276, from: 744, to: 635, noise: 0.16 },
        { length: 0.107, from: 1660, to: 1752, ring: 0.27, noise: 0.2 },
      ),
      win: transient(
        31,
        { length: 0.76, from: 415, to: 107, noise: 1.72, cutoff: 1900 },
        { offset: 0.072, length: 0.84, from: 977, to: 912, ring: 0.29, noise: 0.49 },
        { offset: 0.105, length: 0.7, from: 1450, to: 1585, ring: 0.15, noise: 0.59 },
      ),
      drain: transient(
        308,
        { length: 0.21, from: 330, to: 73, noise: 1.3, cutoff: 2150 },
        { offset: 0.123, length: 0.36, from: 142, to: 61, ring: 0.5, noise: 0.55, cutoff: 1450 },
      ),
    },
    run({ world, events, inputs, tick }, play) {
      if (inputs.some((x) => x.key === "launch" && x.down) && world.singleton(round).holding)
        play({ clip: "spring", pan: 0.55, volume: 0.65 });
      const hits = events.read(sound);
      const { id } = world.singleton(ball);
      const x = world.get(id, pose)?.position[0] ?? 0;
      const side = Math.min(0.75, Math.max(-0.75, x * 0.13));
      if (
        !hits.length &&
        world.singleton(round).phase === "playing" &&
        events
          .read(collision)
          .some(({ value }) => value.type === "begin" && (value.a === id || value.b === id))
      ) {
        play({ clip: "rail", volume: 0.39, pan: side, rate: 0.88 + (tick % 17) * 0.014 });
      }
      for (const { value: clip } of hits) {
        const pan =
          clip === "flipper" ? (inputs.some((x) => x.key === "left" && x.down) ? -0.5 : 0.5) : side;
        play({ clip, volume: volumes[clip], pan, rate: 0.95 + (tick % 11) * 0.01 });
      }
    },
  });
}
