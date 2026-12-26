import type { Memory } from "@crystal/resources";
import { kinds } from "./effects.ts";
import type { Layer } from "./mix.ts";
import { layer, rate, shot } from "./synthesis.ts";

export const layers: Layer[] = ["temple", "reed", "battle", "fury", "pulse", "rain", "falls"];

function pcm(left: Float32Array, right?: Float32Array) {
  const data = new AudioBuffer({
    sampleRate: rate,
    length: left.length,
    numberOfChannels: right ? 2 : 1,
  });
  data.getChannelData(0).set(left);
  if (right) data.getChannelData(1).set(right);
  return data;
}

export function clips(memory: Memory) {
  const clips: Record<string, AudioBuffer> = {};
  const work = memory.reserve("Veilward audio synthesis", { ram: 12 * 1024 ** 2 });
  try {
    for (const name of layers) {
      const stereo = name === "rain" || name === "falls" || name === "temple";
      clips[name] = pcm(layer(name, 0), stereo ? layer(name, 1) : undefined);
    }
    for (const id of kinds) clips[id] = pcm(shot(id));
    return clips;
  } finally {
    work.release();
  }
}
