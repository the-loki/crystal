import { randomStream } from "@crystal/core";

export const rate = 16000;
const step = (Math.PI * 2) / rate;
export function finish(data: Float32Array, amplitude: number, loop = false) {
  let energy = 0,
    mean = 0;
  for (let i = 0; i < data.length; i++) {
    const x = data[i];
    mean += x;
    energy += x * x;
  }
  mean /= data.length;
  const gain = amplitude / Math.sqrt(energy / data.length);
  for (let i = 0; i < data.length; i++) {
    const edge = loop ? 1 : Math.min(1, i / 29, (data.length - 1 - i) / 620);
    data[i] = 0.86 * Math.tanh((data[i] - mean) * gain) * edge;
  }
  return data;
}
interface Tone {
  hz: number;
  end?: number;
  volume: number;
  attack?: number;
  decay?: number;
  noise?: number;
  cut?: number;
}
export function track(seconds: number, seed: number) {
  const random = randomStream(seed);
  const data = new Float32Array(Math.round(rate * seconds));
  function strike(
    at: number,
    length: number,
    { hz, end = hz, volume, attack = 0.003, decay = 5, noise = 0, cut = 3200 }: Tone,
  ) {
    const start = Math.round(at * rate),
      n = Math.round(length * rate);
    const low = 1 - Math.exp(-cut * step),
      high = 1 - Math.exp(-cut * 0.123 * step);
    const release = Math.exp(-decay / n),
      glide = Math.exp(-7 / n);
    const fade = Math.min(n * 0.17, 390);
    const rise = 1 / Math.max(1, rate * attack);
    let phase = 0,
      g = volume,
      brightness = 1,
      body = 0,
      edge = 0;
    for (let i = 0; i < n; i++) {
      phase += step * (end + (hz - end) * brightness);
      if (noise) {
        body += low * (random() * 2 - 1 - body);
        edge += high * (body - edge);
      }
      const amp = g * Math.min(1, i * rise, (n - i - 1) / fade);
      data[(start + i) % data.length] += amp * (Math.sin(phase) + (body - edge) * noise);
      g *= release;
      brightness *= glide;
    }
  }
  function bell(at: number, hz: number, length: number, gain: number) {
    strike(at, length, { hz, volume: gain, attack: 0.007 });
    strike(at, length * 0.735, { hz: hz * 2.012, volume: gain * 0.46 });
    strike(at, length * 0.59, { hz: hz * 2.763, volume: gain * 0.21 });
    strike(at, length * 0.41, { hz: hz * 4.148, volume: gain * 0.14 });
  }
  function room(offset: number, wet: number, loop = false) {
    const delay = Math.round(offset * rate);
    // Prime the delay with the end of a loop without changing its dry signal.
    const ring = new Float32Array(delay);
    let damp = 0;
    const warmup = loop ? delay * 9 : 0;
    for (let i = -warmup; i < data.length; i++) {
      const slot = (i + warmup) % delay;
      const dry = data[i < 0 ? ((i % data.length) + data.length) % data.length : i];
      damp += 0.57 * (ring[slot] - damp);
      ring[slot] = dry + wet * damp;
      if (i >= 0) data[i] = ring[slot];
    }
  }
  return { data, strike, bell, room, random };
}
export type Track = ReturnType<typeof track>;
