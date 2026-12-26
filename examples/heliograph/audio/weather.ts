import { randomStream } from "@crystal/engine";
import { flow, rate } from "./synthesis.ts";

function limit(track: Float32Array) {
  const peak = track.reduce((m, n) => Math.max(m, Math.abs(n)), 0.001);
  for (let i = 0; i < track.length; i++) track[i] *= 0.82 / peak;
  return track;
}

export function shower(seed: number) {
  const random = randomStream(seed);
  const bed = flow(seed, 3.41, 1360, 7460);
  for (let i = 0; i < bed.length; i++) bed[i] *= 0.41;
  for (let j = 0; j < 623; j++) {
    const start = 320 + Math.floor(random() * (bed.length - 1040));
    const hz = (2 * Math.PI * (1080 + random() * 3100)) / rate;
    const level = 0.043 + 0.37 * random() ** 3;
    for (let i = 0; i < 600; i++) {
      const envelope = level * (1 - Math.exp(-0.4 * i)) * Math.exp(-i * 0.015);
      bed[start + i] +=
        envelope * (Math.sin(hz * i * (1 + 0.00043 * i)) + 0.36 * (2 * random() - 1));
    }
  }
  return limit(bed);
}

export function roll() {
  const seconds = 5.2;
  const body = flow(217, seconds, 33, 156);
  const rim = flow(541, seconds, 150, 1320);
  const rough = flow(877, seconds, 610, 4440);
  for (let i = 0; i < body.length; i++) {
    const t = i / rate;
    const contact = Math.min(t * 280, 1);
    const rumble = 0.81 + 0.21 * Math.sin(t * 6) + 0.15 * Math.sin(t * 19);
    const wall = Math.exp(-6.2 * (t - 0.91) ** 2) + 0.6 * Math.exp(-4 * (t - 2.13) ** 2);
    const tail = Math.min(1, (seconds - t) * 1.5);
    const core = rumble * Math.exp(-t * 1.12) + wall * 0.19;
    const echo = 0.48 * Math.exp(-t * 3.4) + 0.11 * wall;
    const crack = 0.67 * Math.exp(-t * 11) + 0.17 * Math.exp(-Math.abs(t - 0.134) * 41);
    body[i] = contact * tail * (core * body[i] + echo * rim[i] + crack * rough[i]);
  }
  return limit(body);
}
