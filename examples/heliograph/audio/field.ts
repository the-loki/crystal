import { randomStream } from "@crystal/engine";
import type { Vec3 } from "@crystal/geometry";
import { orbit } from "../weather/orbit.ts";
import { waveWind } from "../weather/sky.ts";
import { type Ear, project } from "./ear.ts";
import { districts, railway, shore } from "./sites.ts";
import type { accents, beds } from "./textures.ts";

export type Loop = keyof typeof beds;
export type Cue = keyof typeof accents;
export interface Source<Id extends string = Loop | Cue> {
  clip: Id;
  position: Vec3;
  pan: number;
  volume: number;
  rate: number;
}
export interface SiteMix {
  ear: Ear;
  wind: number;
  night: number;
  bed(clip: Loop, at: Vec3, reach: number, gain: number, rate?: number, velocity?: Vec3): void;
  cue(
    clip: Cue,
    at: Vec3,
    reach: number,
    gain: number,
    period: number,
    seed: number,
    spread?: number,
  ): void;
}

function rank(a: Source, b: Source) {
  return b.volume - a.volume;
}
export function field(ear: Ear, weather: { rain: number; sand: number }, tick: number) {
  const wind = waveWind(weather, ear.time);
  const night = Math.max(ear.hush, orbit(ear.hour).darkness);
  const layers: Source<Loop>[] = [],
    events: Source<Cue>[] = [];
  const quiet = 1 - 0.85 * ear.hush;
  function bed(clip: Loop, position: Vec3, reach: number, gain: number, rate = 1, velocity?: Vec3) {
    const p = project(ear, position, reach, velocity);
    const volume = p.gain * gain * quiet;
    if (volume < 0.003) return;
    const pan = p.pan * (clip === "gust" ? 0.42 : clip === "arcade" ? 0.69 : 1);
    const source = { clip, position, volume, pan, rate: rate * p.shift };
    const i = layers.findIndex((s) => s.clip === clip);
    if (i < 0) layers.push(source);
    else if (layers[i].volume < volume) layers[i] = source;
  }
  function cue(
    clip: Cue,
    at: Vec3,
    reach: number,
    gain: number,
    period: number,
    seed: number,
    spread = 12,
  ) {
    if (gain <= 0) return;
    // The world clock owns the call schedule, including inaudible intervals.
    // Seeking or crossing a sound radius never restarts the local sequence.
    const frame = Math.floor((tick - 1) / 3);
    const random = randomStream(seed + Math.floor(frame / period) * 541);
    if (frame % period !== Math.floor(period * (0.13 + 0.74 * random()))) return;
    const position: Vec3 = [
      at[0] + (2 * random() - 1) * spread,
      at[1],
      at[2] + (2 * random() - 1) * spread,
    ];
    const p = project(ear, position, reach);
    const volume = p.gain * gain * quiet * (0.83 + 0.17 * random());
    if (volume < 0.009) return;
    events.push({ clip, position, volume, pan: p.pan, rate: p.shift * (0.78 + 0.47 * random()) });
  }
  const input = { ear, wind, night, bed, cue };
  districts(input);
  shore(input);
  railway(input);
  layers.sort(rank);
  events.sort(rank);
  if (layers.length > 4) layers.length = 4;
  if (events.length > 2) events.length = 2;
  const combined = layers.reduce((energy, s) => energy + s.volume * s.volume, 0);
  if (combined > 0.52) {
    const trim = Math.sqrt(0.52 / combined);
    for (const item of layers) item.volume *= trim;
  }
  return { layers, events, wind, night };
}
export type Field = ReturnType<typeof field>;
