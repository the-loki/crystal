import { transient } from "@crystal/example-sound";
import type { Memory } from "@crystal/resources";
import { flow, mallet, pcm, rotor, strings } from "./synthesis.ts";

import { roll, shower } from "./weather.ts";

function echo(length: number, spacing: number, ...tones: number[]) {
  return transient(
    938,
    ...tones.map((hz, i) => ({
      offset: spacing * i,
      length,
      from: hz * 1.009,
      to: hz,
      attack: 0.009,
      ring: 0.6,
      noise: 0.088,
      cutoff: 2010,
    })),
  );
}

function instruments() {
  return {
    tower: transient(
      72,
      { length: 2.7, from: 130, to: 98, ring: 0.57, noise: 0.83, cutoff: 625, attack: 0.32 },
      {
        offset: 0.34,
        length: 2,
        from: 305,
        to: 295,
        ring: 0.28,
        noise: 1.3,
        cutoff: 285,
        attack: 0.23,
      },
    ),
    contact: transient(
      78,
      { length: 0.56, from: 183, to: 44, noise: 2, ring: 0.84, cutoff: 480 },
      { length: 0.31, from: 830, to: 153, offset: 0.06, ring: 0.35, noise: 1.3 },
      { length: 0.26, from: 424, to: 96, offset: 0.12, ring: 0.27, noise: 1.1, cutoff: 1850 },
    ),
    clutch: transient(
      172,
      { length: 0.26, from: 367, to: 104, noise: 2.1, ring: 0.68, cutoff: 1167 },
      { length: 0.35, offset: 0.048, from: 189, to: 75, ring: 0.75, noise: 0.6, cutoff: 767 },
    ),
    sweep: transient(
      54,
      { length: 1.89, from: 164, to: 53, attack: 0.17, ring: 0.4, noise: 2.8, cutoff: 566 },
      {
        length: 1.66,
        from: 112,
        to: 493,
        attack: 0.225,
        offset: 0.12,
        ring: 0.12,
        noise: 1.29,
        cutoff: 1340,
      },
    ),
    ping: echo(0.24, 0.06, 1318.51, 987.77),
    lock: echo(0.47, 0.104, 659.255, 987.77),
    lost: echo(0.26, 0.06, 493.88, 369.99),
    scan: echo(0.094, 0.021, 587.33, 1174.66),
    link: echo(1.145, 0.13, 329.628, 493.88, 783.99, 880, 987.77),
    corona: echo(3.1, 0.211, 164.814, 246.94, 369.994, 493.88, 659.255, 739.99),
  };
}

export function clips(memory: Memory) {
  const work = memory.reserve("HELIOGRAPH audio synthesis", { ram: 10 * 1024 ** 2 });
  try {
    return {
      rain: pcm(shower(79), shower(17)),
      thunder: pcm(roll()),
      turbines: pcm(rotor()),
      fans: pcm(flow(17, 2.377, 32, 287), flow(19, 2.377, 36, 327)),
      air: pcm(flow(59, 3.256, 145, 1240), flow(67, 3.256, 148, 1310)),
      water: pcm(flow(83, 2.944, 553, 4530), flow(71, 2.944, 658, 4420)),
      mallet: pcm(mallet()),
      strings: pcm(strings(0), strings(1)),
      beat: transient(
        98,
        { length: 0.72, from: 138, to: 54, ring: 0.936, noise: 0.52, cutoff: 580, attack: 0.004 },
        { length: 0.41, from: 328, to: 64, ring: 0.24, noise: 0.19, attack: 0.013 },
      ),
      ...instruments(),
    };
  } finally {
    work.release();
  }
}
