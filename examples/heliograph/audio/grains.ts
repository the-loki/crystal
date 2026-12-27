import { randomStream } from "@crystal/engine";
import { rate } from "./synthesis.ts";

export const tau = Math.PI * 2;

// Two poles per edge. Scale the passband before layering quiet transients
// so that the narrower rumble does not disappear behind a broad spray.
export function band(seed: number, low: number, high: number) {
  const noise = randomStream(seed);
  const a = 1 - Math.exp((-tau * high) / rate),
    b = 1 - Math.exp((-tau * low) / rate);
  const scale = Math.sqrt(rate / (high - low));
  let p = 0,
    q = 0,
    r = 0,
    s = 0;
  return () => {
    p += a * (noise() * 2 - 1 - p);
    q += a * (p - q);
    r += b * (q - r);
    s += b * (q - r - s);
    return (q - r - s) * scale;
  };
}

export function strike(t: number, decay: number, attack = 0.002) {
  if (t <= 0) return 0;
  return (1 - Math.exp(-t / attack)) * Math.exp(-t / decay);
}

export function texture(seconds: number, sample: (t: number) => number, loop = true) {
  const n = Math.round(rate * seconds);
  const overlap = loop ? Math.round(rate * 0.104) : 0;
  const data = new Float32Array(n + overlap);
  for (let i = 0; i < data.length; i++) data[i] = sample((i - overlap) / rate);
  // Equal-power crossfade into the pre-roll, retaining a genuine adjacent
  // pair of samples at the seam even for dry, high-frequency textures.
  for (let i = 0; i < overlap; i++) {
    const phase = (Math.PI * 0.5 * (i + 1)) / overlap;
    data[n + i] = Math.cos(phase) * data[n + i] + Math.sin(phase) * data[i];
  }
  const track = data.subarray(overlap);
  const dc = track.reduce((s, n) => s + n, 0) / n;
  let peak = 0.001,
    energy = 0;
  for (let i = 0; i < n; i++) {
    const fade = loop ? 1 : Math.min(1, i / 48, (n - 1 - i) / 510);
    const a = (track[i] - dc) * fade;
    peak = Math.max(peak, Math.abs(a));
    energy += a * a;
    track[i] = a;
  }
  const gain = Math.min(0.845 / peak, 0.18 * Math.sqrt(n / energy));
  for (let i = 0; i < n; i++) track[i] *= gain;
  return track;
}

// A collection of irregularly spaced, softly overlapping grains.
export function bursts(seed: number, mean: number, duration: number) {
  const random = randomStream(seed);
  let next = 0,
    begin = -2,
    length = duration,
    level = 0;
  return (t: number) => {
    if (t >= next) {
      begin = next;
      next = begin + mean * (0.56 + random());
      length = duration * (0.7 + 0.56 * random());
      level = 0.25 + 0.75 * random();
    }
    const p = (t - begin) / length;
    if (p <= 0 || p >= 1) return 0;
    return Math.sin(Math.PI * p) ** 2 * level;
  };
}

// A small trapped air cavity moves upward in pitch as it collapses.
// Vary both its radius and lifetime independently between impacts.
export function bubbles(seed: number) {
  const random = randomStream(seed);
  let start = 0,
    next = 0,
    speed = 0,
    level = 0;
  return (t: number) => {
    if (t >= next) {
      start = t;
      next = t + 0.043 + 0.083 * random();
      speed = tau * (384 + 1360 * random() ** 2);
      level = 0.31 + random() * 0.69;
    }
    const age = t - start;
    return level * strike(age, 0.011, 0.0012) * Math.sin(speed * age * (1 + 1.66 * age));
  };
}
