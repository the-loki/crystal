import { randomStream } from "@crystal/core";
import { level, rate, turn } from "./synthesis.ts";

// Eight bars, 120 BPM. The stereo plucks share the bass but answer each
// other a dotted eighth apart. Delays wrap into the first bar.
const voicings = [
  [38, 53, 57, 60, 64],
  [38, 53, 57, 64, 69],
  [34, 53, 57, 62, 65],
  [34, 53, 55, 62, 69],
  [41, 53, 57, 60, 67],
  [41, 52, 57, 60, 69],
  [36, 52, 55, 62, 67],
  [36, 52, 55, 60, 64],
];
const melody = [4, 2, 3, 1, 2, 3, 4, 2];

export function score(channel: number) {
  const out = new Float32Array(16 * rate);
  voicings.forEach(([root, ...chord], bar) => {
    const start = bar * 2;
    for (let beat = 0; beat < 4; beat++) {
      const offset = start + 0.5 * beat;
      note(out, offset + 0.22, root + (beat === 3 ? 12 : 0), 0.38, 0.65);
      note(out, offset + 0.43, root, 0.14, 0.29);
    }
    chord.forEach((pitch, i) => {
      note(out, start, pitch, 2.48, 0.13, (channel - 0.5) * (i % 2 ? -0.005 : 0.005));
    });
    for (let i = 0; i < 8; i++) {
      if ((bar % 2 === 0 && i === 4) || i === 7) continue;
      const p = chord[melody[(i + bar * 3) % 8] - 1];
      const offset = start + i * 0.25 + (i % 2) * 0.018;
      const volume = (i + channel) % 2 ? 0.17 : 0.33;
      note(out, offset, p + 12, 0.55, volume);
      note(out, offset + 0.375, p + 12, 0.54, 0.12);
    }
  });
  return level(out, 0.25);
}

function note(
  out: Float32Array,
  offset: number,
  pitch: number,
  length: number,
  gain: number,
  detune = 0,
) {
  const start = Math.round(offset * rate),
    n = Math.round(length * rate);
  const step = (turn / rate) * 440 * 2 ** ((pitch - 69) / 12) * (1 + detune);
  // Advance a unit phasor. Its harmonics share the same sine and cosine.
  const dx = Math.cos(step),
    dy = Math.sin(step),
    release = Math.exp(-4 / n);
  let x = 1,
    y = 0,
    tail = 1;
  for (let i = 0; i < n; i++) {
    const u = i / n;
    const amp = length > 2 ? 4 * u * (1 - u) : Math.min(1, i / 130, (n - i) / 360) * tail;
    const tone = y * (1 + 0.64 * x + 0.15 * (4 * x * x - 1));
    out[(start + i) % out.length] += gain * amp * tone;
    const next = dx * x - dy * y;
    y = dy * x + dx * y;
    x = next;
    tail *= release;
  }
}

export function drums() {
  const random = randomStream(70);
  const out = new Float32Array(4 * rate);
  let mid = 0,
    high = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate,
      beat = t % 0.5,
      sub = beat % 0.125;
    const noise = 2 * random() - 1;
    mid += 0.21 * (noise - mid);
    high += 0.77 * (noise - high);
    const kick =
      Math.sin(turn * (54 * beat + 1.85 * (1 - Math.exp(-beat * 64)))) * Math.exp(-beat * 14);
    const clap =
      t % 1 < 0.5 ? 0 : (1.9 * mid + 0.28 * Math.sin(180 * turn * beat)) * Math.exp(-beat * 21);
    const hat = (high - mid) * Math.exp(-sub * (beat > 0.24 ? 62 : 125));
    const edge = Math.min(1, sub * 2100, (0.125 - sub) * 2100);
    out[i] = kick + clap + hat * edge * (beat < 0.24 ? 0.15 : 0.32);
  }
  return level(out, 0.255);
}
