import {
  component,
  type Entity,
  event,
  type Optional,
  type System,
  type World,
} from "@crystal/core";
import { probe, type Vec3 } from "@crystal/volumes";

const paths = [
  [4.2, 13736, -2740],
  [9.7, 12248, -2920],
  [14.6, 11240, -1680],
  [22.4, 13811, -1880],
  [28.3, 11020, -3440],
  [34, 14104, -4060],
  [40, 11441, -2530],
] as const;
const cycle = 42;
const duration = 0.81;

interface Wave {
  seed: number;
  time: number;
  point: Vec3;
}

export interface Flash extends Wave {
  age: number;
  strength: number;
}

interface Conditions {
  pending: Wave[];
  last: number;
  time: number;
  rain: number;
  sand: number;
  flash: number;
}
export const discharge = event<Wave>("weather.discharge");
export const thunder = event<Wave>("weather.thunder");
export const conditions = component<Conditions>("weather.conditions");

export function front(height: (x: number, z: number) => number) {
  const sites = paths.map(([time, x, z]) => ({ time, point: [x, height(x, z), z] as Vec3 }));
  function at(seconds: number): Optional<Flash> {
    const turn = Math.floor(seconds / cycle);
    for (const [id, site] of sites.entries()) {
      const time = site.time + cycle * turn;
      const age = seconds - time;
      if (age < -1e-9 || age > duration) continue;
      const seed = turn * sites.length + id;
      const t = Math.max(0, age);
      const strength = (1 - Math.exp(-t * 70)) * Math.exp(-t * 6.54) * (1 - t / duration);
      return { seed, time, point: site.point, age: t, strength: Math.min(1, strength * 1.415) };
    }
  }
  return { at };
}
export type Front = ReturnType<typeof front>;

type Forecast = (position: Vec3) => Pick<Conditions, "rain" | "sand">;
const speed = 343;
const range = 6900;
function distance(a: Vec3, b: Vec3) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}
export function exposure(flash: Flash, position: Vec3, rain: number) {
  const fade = Math.min(1, Math.max(0, (range - distance(position, flash.point)) / 1800));
  return rain * flash.strength * fade * fade * (3 - 2 * fade);
}

export function observe(
  world: World,
  observer: Entity,
  storm: Front,
  forecast: Forecast,
): System<unknown> {
  const state: Conditions = { pending: [], last: -1, time: 0, rain: 0, sand: 0, flash: 0 };
  world.set(observer, conditions, state);
  return {
    phase: "late",
    run({ tick, dt, events }) {
      const position = world.require(observer, probe).position;
      if (!position) return;
      const local = forecast(position);
      const now = tick * dt;
      const flash = storm.at(now);
      state.time = now;
      state.rain = local.rain;
      state.sand = local.sand;
      state.flash = flash ? exposure(flash, position, state.rain) : 0;
      if (flash && state.last !== flash.seed) {
        state.last = flash.seed;
        const { seed, point, time } = flash;
        const wave = { seed, point, time };
        if (forecast(point).rain > 0) {
          events.emit(discharge, wave);
          state.pending.push(wave);
        }
      }
      let count = 0;
      for (const wave of state.pending) {
        const radius = (now - wave.time) * speed;
        if (radius > range) continue;
        if (distance(position, wave.point) <= radius + 1e-6) events.emit(thunder, wave);
        else state.pending[count++] = wave;
      }
      state.pending.length = count;
    },
  };
}
