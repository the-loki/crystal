import { randomStream } from "@crystal/core";

export const rate = 24000;
export const turn = 2 * Math.PI;

export function level(out: Float32Array, gain: number) {
  let sum = 0,
    energy = 0;
  for (let i = 0; i < out.length; i++) {
    const x = out[i];
    sum += x;
    energy += x * x;
  }
  const dc = sum / out.length,
    scale = gain / Math.sqrt(energy / out.length);
  let shift = 0;
  for (let i = 0; i < out.length; i++) {
    out[i] = 0.91 * Math.tanh((out[i] - dc) * scale);
    shift += out[i];
  }
  shift /= out.length;
  for (let i = 0; i < out.length; i++) out[i] -= shift;
  return out;
}

// Wrap the tail of each firing into the head of the next 720° cycle.
export function exhaust(rpm: 1200 | 4200) {
  const out = new Float32Array(1.6 * rate);
  const random = randomStream(rpm);
  const bank = [1, -1, 1, 1, -1, 1, -1, -1];
  const firings = (rpm * 1.6) / 15;
  const interval = out.length / firings;
  const idle = rpm === 1200;
  const pulses = bank.map(() => cylinder(random, idle));
  for (let i = 0; i < firings; i++) {
    const side = bank[i % 8],
      t = (turn * i) / firings;
    const wobble = (Math.sin(t * 3) + 0.7 * Math.sin(t * 8)) * (idle ? 0.145 : 0.106);
    const delay = side * (idle ? 0.083 : 0.082) + wobble + (random() - 0.5) * (idle ? 0.14 : 0.104);
    const hit = Math.round(interval * (i + delay)) + out.length;
    const force = (1 + 0.23 * side) * (0.73 + 0.54 * random());
    const pulse = pulses[i % 8];
    for (let j = 0; j < pulse.length; j++) out[(hit + j) % out.length] += force * pulse[j];
  }
  return level(out, 0.41);
}

function cylinder(random: () => number, idle: boolean) {
  const pulse = new Float32Array(rate * 0.041);
  const manifold = (idle ? 103 : 149) * (1 + random() * 0.1);
  const tail = (idle ? 252 : 333) * (1 + random() * 0.12);
  let gas = 0;
  for (let j = 0; j < rate * 0.041; j++) {
    const t = j / rate,
      phase = t * turn;
    gas += 0.42 * (random() * 2 - 1 - gas);
    const core = Math.sin(phase * manifold) * Math.exp(-t * 141);
    const body = Math.sin(phase * tail) * Math.exp(-t * 202);
    const strike =
      (0.49 * Math.sin(phase * 721) + 0.24 * Math.sin(phase * 1320) + gas * 1.2) *
      Math.exp(-t * 532);
    pulse[j] = Math.min(1, j / 4) * (0.93 * core + body + strike);
  }
  return pulse;
}

// Equal-power crossfade for broadband layers with no common period.
function texture(seconds: number, sample: (time: number) => number) {
  const n = seconds * rate,
    overlap = rate * 0.065;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = sample(i / rate);
  for (let i = 0; i < overlap; i++) {
    const w = (turn * i) / (4 * overlap);
    out[i] = Math.cos(w) * sample((n + i) / rate) + Math.sin(w) * out[i];
  }
  return level(out, 0.31);
}

type Air = "surf" | "wind" | "road" | "jet";

export function air(name: Air, channel: number) {
  const random = randomStream(name.charCodeAt(0) * 813 + channel);
  let low = 0,
    mid = 0,
    fizz = 0,
    ripple = 0;
  return texture(name === "surf" ? 6 : 2, (time) => {
    const noise = random() * 2 - 1,
      t = turn * time;
    low += 0.026 * (noise - low);
    mid += 0.14 * (noise - mid);
    fizz += 0.55 * (noise - fizz);
    ripple += 0.001 * (noise - ripple);
    switch (name) {
      case "wind":
        return (1 + 0.22 * Math.sin(t) + ripple * 6) * (low + 0.23 * (mid - low) + 0.065 * fizz);
      case "surf": {
        const crest = 0.5 + 0.5 * Math.sin(t / 3 + 0.6 * Math.sin(t / 6) + 0.4 * channel);
        return low * 0.69 + mid * 0.25 + crest * crest * (mid * 0.3 + (fizz - mid) * 0.43);
      }
      case "road":
        return (
          (low + 0.52 * (mid - low)) * (1 + 0.16 * Math.sin(23 * t) + ripple * 3) +
          0.04 * Math.sin(92 * t)
        );
      case "jet":
        return (
          mid * 0.64 + 0.36 * fizz + 0.075 * Math.sin(706 * t + 1.2 * Math.sin(2 * t) + ripple * 13)
        );
    }
  });
}

export function tire() {
  const random = randomStream(19);
  let hiss = 0,
    rub = 0,
    phase = 0;
  return texture(2, (time) => {
    const t = turn * time;
    hiss += 0.5 * (random() * 2 - 1 - hiss);
    rub += 0.003 * (hiss - rub);
    phase += (turn / rate) * (735 + 65 * Math.sin(3 * t) + 1360 * rub);
    const chirp = Math.sin(phase) + 0.45 * Math.sin(phase * 1.21);
    return (hiss + chirp * (0.65 + rub * 8)) * (1 + 0.18 * Math.sin(21 * t));
  });
}
