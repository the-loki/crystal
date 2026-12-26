import { finish, rate, type Track, track } from "./instrument.ts";
import type { CueKind } from "./mix.ts";

const lengths = {
  start: 2.38,
  step: 0.33,
  jump: 0.49,
  land: 0.53,
  slash1: 0.54,
  slash2: 0.63,
  slash3: 0.78,
  roll: 0.59,
  parry: 1.36,
  guard: 0.685,
  burst: 1.87,
  heal: 1.76,
  hurt: 0.61,
  hit: 0.45,
  kill: 1.125,
  strike: 0.71,
  launch: 0.82,
  slam: 1.7,
  sweep: 1.28,
  storm: 2.3,
  lightning: 1.17,
  awaken: 2.51,
  charge: 1.29,
  checkpoint: 1.86,
  down: 2.52,
  victory: 3.38,
  thunder: 4.2,
} satisfies Record<CueKind, number>;
export const kinds = Object.keys(lengths) as CueKind[];

function blow(t: Track, at: number, depth: number, weight: number) {
  t.strike(at, 0.375, { hz: depth * 3.17, end: depth, volume: weight, noise: 1.86, cut: 648 });
  t.strike(at + 0.008, 0.153, {
    hz: depth * 4.6,
    end: depth * 1.8,
    volume: weight * 0.56,
    noise: 2.18,
    cut: 2031,
  });
}

function slash(t: Track, hz: number, duration: number) {
  const peak = duration * 0.245;
  t.strike(0, duration, {
    hz: hz * 2.7,
    end: hz * 0.38,
    attack: peak,
    decay: 3.79,
    volume: 0.53,
    noise: 4.8,
    cut: 1049,
  });
  t.strike(0.041, duration * 0.81, {
    hz: hz * 3,
    end: hz * 0.6,
    attack: peak * 0.74,
    volume: 0.51,
    noise: 3.88,
    cut: 2830,
  });
  t.strike(peak, 0.233, { hz: hz * 0.44, end: hz * 0.19, volume: 0.24, noise: 1.04, cut: 491 });
}

function metal(t: Track, at: number, root: number, life: number, gain: number) {
  const partials = [1, 1.61, 2.39, 3.28, 4.716];
  partials.forEach((ratio, i) => {
    t.strike(at + 0.003 * i, life * (1 - 0.124 * i), {
      hz: root * ratio * 1.049,
      end: root * ratio,
      volume: gain * (1 - i * 0.14),
      noise: 0.39,
      cut: 4122,
    });
  });
}

function foot(t: Track, id: CueKind) {
  const step = id === "step";
  const force = step ? 0.52 : 1;
  t.strike(0, 0.205, { hz: 164, end: 78, volume: force, noise: 2.5, cut: 970 });
  t.strike(0.032, 0.146, { hz: 279, end: 119, volume: 0.28, noise: 3.19, cut: 1763 });
  for (let i = 0; i < (step ? 12 : 31); i++) {
    const hz = 620 + t.random() * 1740;
    t.strike(0.016 + t.random() * 0.144, 0.048, { hz, end: hz * 1.54, volume: 0.113, noise: 0.62 });
  }
  if (id === "jump" || id === "roll") slash(t, 304, 0.388);
  if (id === "roll") blow(t, 0.21, 68, 0.53);
  if (id === "land") blow(t, 0.066, 53, 0.84);
}

function blade(t: Track, id: CueKind) {
  switch (id) {
    case "slash1":
      slash(t, 462, 0.397);
      metal(t, 0.048, 925, 0.398, 0.114);
      break;
    case "slash2":
      slash(t, 347, 0.525);
      metal(t, 0.076, 725, 0.486, 0.138);
      break;
    case "slash3":
      slash(t, 292, 0.664);
      metal(t, 0.194, 539, 0.531, 0.162);
      break;
    case "hit":
      blow(t, 0, 98, 1);
      metal(t, 0.005, 528, 0.392, 0.615);
      break;
    case "guard":
      blow(t, 0, 138, 0.83);
      metal(t, 0.005, 811, 0.621, 0.61);
      break;
    case "parry":
      blow(t, 0, 86, 0.83);
      metal(t, 0.003, 832, 1.262, 0.501);
      t.bell(0.038, 587.33, 1.281, 0.48);
      break;
    case "hurt":
      blow(t, 0, 68, 0.83);
      metal(t, 0.039, 357, 0.431, 0.135);
      break;
    case "kill":
      blow(t, 0, 52, 0.84);
      metal(t, 0.039, 321, 0.89, 0.208);
      blow(t, 0.214, 39, 0.42);
      break;
  }
}

function storm(t: Track, id: CueKind) {
  const far = id === "thunder",
    bolt = id === "lightning";
  const life = far ? 3.7 : bolt ? 0.93 : 1.8;
  for (let i = 0; i < 9; i++) {
    const at = (i / 9) * life * (0.53 + 0.23 * t.random());
    const voice = far ? 45 : 63;
    const energy = (1 - i * 0.093) * (0.72 + t.random() * 0.41);
    t.strike(at, life * 0.466, {
      hz: voice * (1 + t.random()),
      end: voice * 0.72,
      volume: energy,
      attack: far ? 0.13 : i === 0 ? 0.008 : 0.042,
      noise: 8.6,
      cut: far ? 147 : 383,
    });
  }
  if (!far) {
    t.strike(0.025, life, {
      hz: 124,
      end: 43,
      attack: 0.014,
      decay: 3.1,
      volume: 0.94,
      noise: 5.3,
      cut: 784,
    });
    metal(t, 0.012, bolt ? 1042 : 625, life * 0.68, 0.13);
    const strikes = bolt ? 4 : 9;
    for (let i = 0; i < strikes; i++) {
      t.strike(0.006 + i * i * (bolt ? 0.017 : 0.013), 0.137 + 0.163 * t.random(), {
        hz: 285 + t.random() * 399,
        end: 92,
        volume: 0.59 / (1 + i * 0.9),
        noise: 4.1,
        cut: 4510 / (1 + i * 0.61),
      });
    }
  }
}

function enemy(t: Track, id: CueKind) {
  switch (id) {
    case "strike":
      slash(t, 214, 0.541);
      metal(t, 0.153, 412, 0.47, 0.124);
      break;
    case "launch":
      t.strike(0, 0.561, {
        hz: 991,
        end: 145,
        volume: 0.51,
        attack: 0.013,
        noise: 3.62,
        cut: 1180,
      });
      metal(t, 0.03, 592, 0.58, 0.17);
      slash(t, 748, 0.466);
      break;
    case "slam":
      blow(t, 0, 47, 1.15);
      metal(t, 0.012, 157, 0.713, 0.32);
      for (let i = 0; i < 14; i++)
        blow(t, 0.04 + t.random() * 0.783, 44 + t.random() * 133, 0.26 - i * 0.014);
      break;
    case "sweep":
      slash(t, 176, 0.98);
      t.strike(0.239, 0.786, { hz: 271, end: 57, volume: 0.36, noise: 4.9, cut: 496 });
      break;
    case "storm":
    case "thunder":
    case "lightning":
      storm(t, id);
      break;
    case "awaken":
      blow(t, 0, 46, 0.86);
      for (let i = 0; i < 8; i++) metal(t, 0.071 + i * 0.131, 196 + i * 41, 0.694, 0.174);
      t.bell(0.993, 110, 1.508, 1.3);
      break;
  }
}

function magic(t: Track, id: CueKind) {
  switch (id) {
    case "charge":
      t.strike(0.006, 1.186, {
        hz: 102,
        end: 207,
        volume: 0.71,
        noise: 1.33,
        cut: 672,
        attack: 0.58,
        decay: 1.64,
      });
      t.strike(0, 1.108, {
        hz: 155,
        end: 589,
        attack: 0.63,
        decay: 1,
        volume: 0.46,
        noise: 1.17,
        cut: 1284,
      });
      t.bell(0.572, 880, 0.638, 0.34);
      break;
    case "heal":
      t.bell(0, 440, 1.29, 0.42);
      t.bell(0.153, 659.25, 1.34, 0.38);
      t.bell(0.311, 880, 1.37, 0.31);
      break;
    case "checkpoint":
      t.bell(0, 293.66, 1.736, 0.62);
      t.bell(0.194, 440, 1.59, 0.48);
      break;
    case "start":
      slash(t, 213, 0.614);
      t.bell(0.26, 220, 2.08, 0.556);
      t.bell(0.48, 440, 1.74, 0.312);
      break;
    case "down":
      t.strike(0, 2.31, { hz: 183, end: 47, volume: 0.94, noise: 0.62, cut: 415 });
      t.bell(0.015, 146.83, 2.45, 0.626);
      break;
    case "victory":
      [146.83, 220, 293.66, 369.99, 440, 587.33].forEach((hz, i) => {
        t.bell(i * 0.173, hz, 2.41, 0.76 - i * 0.067);
      });
      break;
    case "burst":
      slash(t, 643, 0.522);
      t.strike(0.097, 1.51, { hz: 109, end: 39, volume: 0.97, noise: 4.34, cut: 503 });
      metal(t, 0.161, 443, 1.14, 0.28);
      t.bell(0.424, 880, 1.271, 0.247);
      break;
  }
}

export function shot(id: CueKind) {
  const t = track(lengths[id], kinds.indexOf(id) + 21);
  if (id === "step" || id === "jump" || id === "land" || id === "roll") foot(t, id);
  else {
    blade(t, id);
    enemy(t, id);
    magic(t, id);
  }
  t.room(0.083, 0.289);
  t.room(0.181, 0.177);
  return finish(t.data, id === "thunder" ? 0.13 : 0.172);
}

export function pulse() {
  const t = track(1, 14);
  for (const time of [0, 0.186])
    t.strike(time, 0.31, {
      hz: 117,
      end: 51,
      volume: time ? 0.64 : 1,
      noise: 1.44,
      cut: 164,
      attack: 0.013,
    });
  return finish(t.data, 0.154, true);
}

export function weather(rain: boolean, ch: number) {
  const t = track(rain ? 8 : 5, 308 + ch + (rain ? 7 : 0));
  const n = t.data.length,
    edge = Math.round(rate * 0.124);
  let low = 0,
    mid = 0,
    high = 0,
    gust = 0;
  for (let i = 0; i < n + edge; i++) {
    const source = 2 * t.random() - 1;
    low += 0.027 * (source - low);
    mid += 0.194 * (source - mid);
    high += 0.71 * (source - high);
    gust += 0.000331 * (source - gust);
    const air = rain
      ? 0.24 * low + 0.5 * mid + 0.23 * (high - mid)
      : 1.14 * low + 0.12 * mid + 0.073 * high;
    const x = (1 + 5.1 * gust) * air;
    if (i < n) t.data[i] = x;
    else {
      const q = ((i - n) * Math.PI) / (2 * edge);
      t.data[i - n] = x * Math.cos(q) + t.data[i - n] * Math.sin(q);
    }
  }
  if (rain)
    for (let i = 0; i < 391; i++) {
      const hz = 454 + 1510 * t.random();
      t.strike(t.random() * 8, 0.03 + 0.074 * t.random(), {
        hz,
        end: hz * 1.69,
        volume: 0.08 + 0.44 * t.random() ** 5,
        noise: 1.2,
        cut: 2379,
      });
    }
  return finish(t.data, 0.218, true);
}
