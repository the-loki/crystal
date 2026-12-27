import { pcm, rate } from "./synthesis.ts";

// These low and mid-frequency beds leave room above their passband. Trade
// that bandwidth for two equal-length channels without increasing residency.
const wide = new Set(["plunge", "sluice", "traction", "gust", "arcade"]);
export function spatialBuffer(clip: string, track: Float32Array) {
  if (!wide.has(clip)) return pcm(track);
  const buffer = new AudioBuffer({
    length: track.length / 2,
    numberOfChannels: 2,
    sampleRate: rate / 2,
  });
  reflections(track, buffer.getChannelData(0), buffer.getChannelData(1));
  return buffer;
}

export function reflections(track: Float32Array, left: Float32Array, right: Float32Array) {
  const n = left.length;
  const dry = new Float32Array(n);
  const raw = (i: number) => track[(i + track.length) % track.length];
  for (let i = 0; i < n; i++) {
    const k = 2 * i;
    // Half-band filter before decimation. Wrap around the loop seam.
    dry[i] = (16 * track[k] + 9 * (raw(k - 1) + raw(k + 1)) - raw(k - 3) - raw(k + 3)) / 32;
  }
  // Keep the source on axis and split only the early reflections. Unequal
  // path lengths represent extra travel of 4–26 m in the two directions.
  const at = (i: number) => dry[(i + n) % n];
  for (let i = 0; i < n; i++) {
    const center = 0.567 * dry[i];
    left[i] =
      center +
      0.268 * at(i - 157) +
      0.161 * at(i - 311) -
      0.115 * at(i - 697) +
      0.075 * at(i - 887);
    right[i] =
      center +
      0.268 * at(i - 227) +
      0.161 * at(i - 479) -
      0.115 * at(i - 587) +
      0.075 * at(i - 911);
  }
}
