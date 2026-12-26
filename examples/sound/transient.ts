import { randomStream } from "@crystal/engine";

interface Strike {
  offset?: number;
  length: number;
  from: number;
  to: number;
  ring?: number;
  noise?: number;
  cutoff?: number;
  attack?: number;
}

// A swept, damped resonator with filtered noise for the initial contact.
export function transient(seed: number, ...parts: Strike[]) {
  const rate = 48000;
  const length = Math.ceil(rate * Math.max(...parts.map((p) => (p.offset ?? 0) + p.length)));
  const buffer = new AudioBuffer({ sampleRate: rate, length, numberOfChannels: 1 });
  const data = buffer.getChannelData(0);
  const random = randomStream(seed);
  const turn = (2 * Math.PI) / rate;
  for (const {
    length,
    offset = 0,
    from,
    to,
    ring = 0.7,
    noise = 0.4,
    cutoff = 4300,
    attack = 0.001,
  } of parts) {
    const start = Math.round(offset * rate);
    const n = Math.round(length * rate);
    const filter = 1 - Math.exp(-turn * cutoff);
    let phase = 0,
      air = 0;
    for (let i = 0; i < n; i++) {
      const u = i / n;
      phase += turn * (to + (from - to) * Math.exp(-u * 6));
      air += filter * (2 * random() - 1 - air);
      const edge = Math.min(1, i / (rate * attack), (n - i - 1) / (0.01 * rate));
      const body = Math.sin(phase) + 0.21 * Math.sin(phase * 2.63);
      data[start + i] += edge * Math.exp(-4 * u) * (body * ring + air * noise);
    }
  }
  for (let i = 0; i < data.length; i++) data[i] = Math.tanh(data[i]);
  return buffer;
}
