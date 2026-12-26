import { component, type Entity, type System, type World } from "@crystal/core";
import type { SurveyInput } from "../survey/state.ts";

export const times = ["golden", "dusk", "night", "dawn", "noon", "cycle"] as const;
export const skies = ["local", "clear", "rain", "mist", "dust"] as const;
export type Sun = (typeof times)[number];
export type Weather = (typeof skies)[number];
export type Choice = { type: "sun"; preset?: Sun } | { type: "weather"; preset?: Weather };
const hours = { golden: 17, dusk: 18, night: 0, dawn: 6.11, noon: 12 };

function basis(weather: Weather) {
  return {
    local: +(weather === "local"),
    clear: +(weather === "clear"),
    rain: +(weather === "rain"),
    mist: +(weather === "mist"),
    dust: +(weather === "dust"),
  };
}
function start() {
  return {
    sun: "golden" as Sun,
    weather: "local" as Weather,
    hour: hours.golden,
    origin: hours.golden,
    delta: 0,
    daylight: 1,
    weights: basis("local"),
    from: basis("local"),
    blend: 1,
  };
}
export const cycle = component<ReturnType<typeof start>>("weather.cycle");
type State = ReturnType<typeof start>;
function select(s: State, i: Choice) {
  if (i.type === "sun") {
    const next = i.preset ?? times[(times.indexOf(s.sun) + 1) % times.length];
    if (next === s.sun) return;
    s.sun = next;
    s.origin = s.hour;
    s.delta = next === "cycle" ? 0 : ((hours[next] - s.hour + 36) % 24) - 12;
    s.daylight = next === "cycle" ? 1 : 0;
  } else {
    const next = i.preset ?? skies[(skies.indexOf(s.weather) + 1) % skies.length];
    if (next === s.weather) return;
    s.weather = next;
    s.from = { ...s.weights };
    s.blend = 0;
  }
}

function ease(t: number) {
  return t * t * (3 - 2 * t);
}
function advance(t: number) {
  return t > 1 - 1e-9 ? 1 : t;
}
function tick(s: State, dt: number) {
  if (s.sun === "cycle") s.hour = (s.hour + dt * 0.1) % 24;
  else if (s.daylight < 1) {
    s.daylight = advance(s.daylight + dt / 3);
    s.hour = s.daylight === 1 ? hours[s.sun] : (s.origin + 24 + s.delta * ease(s.daylight)) % 24;
  }
  if (s.blend < 1) {
    s.blend = advance(s.blend + dt / 2);
    const t = ease(s.blend);
    for (const key of skies) s.weights[key] = (1 - t) * s.from[key] + t * Number(key === s.weather);
  }
}

export function daylightCycle(world: World, observer: Entity): System<SurveyInput> {
  world.set(observer, cycle, start());
  return {
    phase: "input",
    run({ dt, inputs }) {
      const state = world.require(observer, cycle);
      for (const command of inputs) {
        if (command.type === "weather" || command.type === "sun") select(state, command);
        if (command.type === "restart") Object.assign(state, start());
      }
      tick(state, dt);
    },
  };
}

export function reading(s: State) {
  return { sun: s.sun, weather: s.weather, hour: s.hour, daylight: s.daylight, blend: s.blend };
}
