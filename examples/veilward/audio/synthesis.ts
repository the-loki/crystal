import { pulse, weather } from "./effects.ts";
import type { Layer } from "./mix.ts";
import { score } from "./music.ts";

export { shot } from "./effects.ts";
export { rate } from "./instrument.ts";
export function layer(name: Layer, channel: number) {
  switch (name) {
    case "rain":
    case "falls":
      return weather(name === "rain", channel);
    case "pulse":
      return pulse();
    default:
      return score(name, channel);
  }
}
