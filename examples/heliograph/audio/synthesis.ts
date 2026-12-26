import { randomStream } from "@crystal/engine";

export const rate = 24000;
const tau = Math.PI * 2;
const sine = Math.sin;
export function pcm(...channels: Float32Array[]) {
  const buffer = new AudioBuffer({
    length: channels[0].length,
    sampleRate: rate,
    numberOfChannels: channels.length,
  });
  for (const [i, channel] of channels.entries()) buffer.getChannelData(i).set(channel);
  return buffer;
}
function gain(a: Float32Array) {
  let peak = 0.005;
  for (const v of a) peak = Math.max(peak, Math.abs(v));
  for (let i = 0; i < a.length; i++) a[i] *= 0.76 / peak;
  return a;
}

export function flow(seed: number, seconds: number, low: number, high: number) {
  const random = randomStream(seed);
  const n = Math.floor(rate * seconds),
    a = new Float32Array(n);
  const lo = 1 - Math.exp((-tau * low) / rate),
    hi = 1 - Math.exp((-tau * high) / rate);
  let u = 0,
    v = 0;
  const fade = 1200;
  for (let i = -fade; i < n; i++) {
    const noise = 2 * random() - 1;
    u += lo * (noise - u);
    v += hi * (noise - v);
    const t = (tau * i) / n;
    const sample = (v - u) * (0.79 + 0.122 * sine(3 * t + seed) + 0.06 * sine(8 * t));
    if (i < 0) a[n + i] = sample;
    else if (i > n - fade) a[i] += ((sample - a[i]) * (n - i)) / fade;
    else a[i] = sample;
  }
  // Continue the last few samples into the head of the next loop.
  for (let i = 0; i < 14; i++) a[n - 1 - i] += (a[0] - a[n - 1 - i]) * (1 - i / 14);
  return gain(a);
}
export function rotor() {
  const a = flow(317, 2, 48, 760);
  for (let i = 0; i < a.length; i++) {
    const t = (tau * i) / a.length;
    const carrier = 179 * t + 0.43 * sine(3 * t) + 0.21 * sine(17 * t);
    const pulse = 0.83 + 0.14 * sine(41 * t) + 0.033 * sine(81 * t);
    const gear =
      0.143 * sine(carrier * 2 + 0.6 * sine(98 * t)) +
      0.065 * sine(carrier * 5 + 0.2 * sine(181 * t));
    a[i] =
      pulse * (a[i] * 1.7 + 0.3 * sine(carrier) + gear) +
      0.16 * sine(123 * t) +
      0.1 * sine(127 * t);
  }
  return gain(a);
}
// A bowed fundamental and two softly detuned strings. Each channel has a separate LFO.
export function strings(channel: number) {
  const a = new Float32Array(rate * 5);
  for (let i = 0; i < a.length; i++) {
    const t = (tau * i) / rate,
      u = i / a.length;
    const f = 164.8138 * t + 0.124 * sine(t * 4.335 + channel);
    const main =
      sine(f) + 0.63 * sine(f * 1.0019 + channel * 0.53) + 0.31 * sine(f * 0.997 - channel * 0.32);
    const bow =
      0.34 * sine(f * 2.001 + 0.47 * sine(0.79 * t + channel)) +
      0.14 * sine(3 * f + 0.36 * sine(0.51 * t)) +
      0.066 * sine(5 * f);
    const envelope =
      Math.min(1, u * 7.2) ** 1.55 *
      (1 - u) ** 1.8 *
      (0.85 - 0.115 * sine(t * 0.325 + channel * 0.71));
    a[i] = (main + bow) * envelope;
  }
  return gain(a);
}
export function mallet() {
  const a = new Float32Array(rate * 2);
  for (let i = 0; i < a.length; i++) {
    const t = (tau * i) / rate;
    const x = 329.6276 * t,
      u = i / a.length;
    const tap = (0.55 * sine(3.76 * x) + 0.33 * sine(5.142 * x)) * Math.exp(-34 * u);
    const body = sine(x) + 0.45 * sine(1.995 * x + 0.36 * sine(t * 4)) + 0.37 * sine(0.998 * x);
    a[i] = (body + tap) * Math.min(1, u * 176) * Math.exp(-4.8 * u) * Math.min(1, (1 - u) * 20);
  }
  return gain(a);
}
