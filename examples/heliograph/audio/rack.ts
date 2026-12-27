import type { Mixer } from "@crystal/audio";
import type { Optional } from "@crystal/core";
import type { Flight } from "../flight/state.ts";
import type { Ear } from "./ear.ts";
import { levels } from "./mix.ts";

export type Output = Pick<Mixer, "play" | "stop" | "modulate" | "move">;
interface Channel {
  clip: string;
  volume: number;
  rate: number;
  pan?: number;
}

export function soundBed(
  f: Flight,
  e: Pick<Ear, "position" | "hush" | "velocity">,
  ground: number,
  weather: { rain: number; sand: number },
  wind: number,
  touring: boolean,
): Channel[] {
  const bed = levels(f, ground, e.hush, weather);
  if (touring) {
    const speed = Math.min(1, Math.hypot(...e.velocity) / 162);
    const quiet = 1 - 0.84 * e.hush;
    const shore = ground <= 0 ? Math.max(0, 1 - e.position[1] / 110) : 0;
    bed.turbines.level = bed.fans.level = 0;
    bed.air.level = (0.05 + 0.064 * wind + 0.043 * speed + 0.079 * weather.sand) * quiet;
    bed.air.rate = 0.48 + 0.18 * speed + 0.14 * wind;
    bed.water.level = shore * 0.041 * quiet;
    bed.water.rate = 0.86 + 0.19 * wind;
    bed.rain.level = weather.rain * (0.25 + 0.097 * speed) * quiet;
    bed.rain.rate = 0.96 + 0.24 * speed;
  } else bed.air.level *= 0.919 + 0.21 * wind;
  const channels: Channel[] = [];
  for (const [clip, { level, rate }] of Object.entries(bed)) {
    if (level > 0.002) channels.push({ clip, rate, volume: level });
  }
  return channels;
}

export function rack() {
  const active = new Map<string, { id: number; pan: number }>();
  let output: Optional<Output>;
  let paused = false;
  return {
    update(bus: Output, at: number, layers: readonly Channel[]) {
      output = bus;
      for (const [clip, { id }] of active) {
        if (layers.some((item) => item.clip === clip)) continue;
        bus.stop(id, 0.097, at);
        active.delete(clip);
      }
      for (const { clip, rate, volume, pan } of layers) {
        const level = paused ? 0 : volume;
        const current = active.get(clip);
        if (current && bus.modulate(current.id, { rate, volume: level }, 0.074, at)) {
          if (pan !== undefined) {
            // Move smoothly through a nearby source, even when cutting views.
            current.pan += Math.max(-0.26, Math.min(0.26, 0.65 * (pan - current.pan)));
            bus.move(current.id, current.pan, at);
          }
          continue;
        }
        const engine = clip === "turbines" || clip === "fans";
        const id = bus.play(clip, {
          at,
          volume: level,
          rate,
          loop: true,
          fadeIn: 0.115,
          priority: pan === undefined ? 232 : 141,
          group: engine ? "engine" : "field",
          ...(pan !== undefined && { pan }),
        });
        if (id !== undefined) active.set(clip, { id, pan: pan ?? 0 });
        else active.delete(clip);
      }
    },
    pause(value: boolean) {
      if (paused === value) return;
      paused = value;
      if (paused) for (const { id } of active.values()) output?.modulate(id, { volume: 0 }, 0.14);
    },
  };
}
