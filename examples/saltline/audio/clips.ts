import { transient } from "@crystal/example-sound";
import type { Memory } from "@crystal/resources";
import { drums, score } from "./music.ts";
import { air, exhaust, rate, tire } from "./synthesis.ts";

function pcm(...tracks: Float32Array[]) {
  const buffer = new AudioBuffer({
    sampleRate: rate,
    numberOfChannels: tracks.length,
    length: tracks[0].length,
  });
  tracks.forEach((data, index) => {
    buffer.getChannelData(index).set(data);
  });
  return buffer;
}

function mechanics() {
  return {
    shift: transient(
      31,
      { length: 0.23, from: 227, to: 52, ring: 0.98, noise: 0.54, cutoff: 840 },
      { length: 0.14, from: 950, to: 283, ring: 0.17, noise: 1.05, offset: 0.035 },
      { length: 0.25, from: 158, to: 75, ring: 0.6, noise: 1.3, offset: 0.079, cutoff: 1360 },
    ),
    lift: transient(
      24,
      { length: 0.43, from: 390, to: 78, ring: 0.21, noise: 1.8, cutoff: 1550 },
      { length: 0.14, from: 228, to: 94, ring: 0.4, noise: 1.4, offset: 0.082 },
      { length: 0.12, from: 273, to: 98, ring: 0.28, noise: 1.1, offset: 0.153 },
    ),
    pass: transient(
      73,
      { length: 0.72, from: 385, to: 185, attack: 0.12, ring: 0.67, noise: 1.8, cutoff: 1350 },
      { length: 0.5, from: 194, to: 94, attack: 0.115, ring: 0.98, noise: 1.1, offset: 0.055 },
    ),
    bump: transient(
      3,
      { length: 0.59, from: 197, to: 44, ring: 0.95, noise: 2.6, cutoff: 775 },
      { length: 0.29, from: 875, to: 314, ring: 0.23, noise: 1.3, offset: 0.014 },
      { length: 0.23, from: 412, to: 91, ring: 0.45, noise: 0.95, offset: 0.067 },
      { length: 0.33, from: 182, to: 65, ring: 0.27, noise: 0.76, offset: 0.13 },
    ),
    nitro: transient(
      72,
      { length: 0.94, from: 110, to: 44, attack: 0.017, ring: 0.74, noise: 1.7, cutoff: 720 },
      { length: 0.78, from: 387, to: 938, attack: 0.135, ring: 0.16, noise: 1.9, cutoff: 2300 },
      { length: 0.53, from: 72, to: 43, attack: 0.03, ring: 0.66, noise: 0.45, offset: 0.093 },
    ),
  };
}

function chime(length: number, spacing: number, ...tones: number[]) {
  return transient(
    32,
    ...tones.map((hz, i) => ({
      offset: i * spacing,
      length,
      from: hz * 1.034,
      to: hz,
      ring: 0.56,
      noise: 0.05,
      attack: 0.012,
      cutoff: 1900,
    })),
  );
}

function signals() {
  return {
    count: transient(
      813,
      { length: 0.23, from: 650, to: 587.33, ring: 0.8, noise: 0.12, attack: 0.003 },
      {
        length: 0.28,
        from: 318,
        to: 293.66,
        ring: 0.58,
        noise: 0.11,
        attack: 0.002,
        offset: 0.061,
      },
    ),
    start: chime(0.75, 0.027, 1046.5, 783.99, 523.25),
    charge: chime(0.51, 0.072, 587.33, 880, 1174.66),
    split: chime(0.43, 0.098, 440, 659.25),
    recover: chime(0.54, 0.13, 392, 293.66, 196),
    finish: chime(1.16, 0.138, 293.66, 440, 587.33, 880, 1174.66, 1318.51),
  };
}

export function clips(memory: Memory) {
  // Reserve the PCM and largest temporary stereo pair up front. The mixer
  // takes over the retained AudioBuffers synchronously on return.
  const work = memory.reserve("SALTLINE audio synthesis", { ram: 9 * 1024 ** 2 });
  try {
    return {
      score: pcm(score(0), score(1)),
      drums: pcm(drums()),
      surf: pcm(air("surf", 0), air("surf", 1)),
      idle: pcm(exhaust(1200)),
      rpm: pcm(exhaust(4200)),
      wind: pcm(air("wind", 0), air("wind", 1)),
      road: pcm(air("road", 0), air("road", 1)),
      jet: pcm(air("jet", 0), air("jet", 1)),
      rubber: pcm(tire()),
      ...mechanics(),
      ...signals(),
    };
  } finally {
    work.release();
  }
}
