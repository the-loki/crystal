import { finish, rate, type Track, track } from "./instrument.ts";
import type { Layer } from "./mix.ts";

const beat = 0.625;
const pitch = (n: number) => 110 * 2 ** (n / 12);
// The pedal moves in two-bar steps while the upper voices shift every bar.
const colors = [
  [-5, 2, 9, 14],
  [-5, 7, 14, 19],
  [-9, 3, 10, 14],
  [-9, 5, 10, 17],
  [-2, 5, 10, 17],
  [-2, 5, 12, 15],
  [-7, 0, 5, 12],
  [-7, 2, 9, 17],
];

function bowed(t: Track, ch: number) {
  colors.forEach((chord, i) => {
    chord.forEach((n, j) => {
      const hz = pitch(n) * (1 + (ch - 0.5) * (j === 0 ? 0 : 0.005));
      const gain = j === 0 ? 0.615 : j === 1 ? 0.433 : 0.31;
      const start = i * 4 * beat + j * 0.042;
      t.strike(start, 4.5, { hz: hz * 0.995, end: hz, volume: gain, attack: 1.7, decay: 1.72 });
      t.strike(start + 0.09, 3.22, {
        hz: hz * 2.01,
        volume: gain * 0.216,
        attack: 0.86,
        decay: 2.31,
        noise: 0.34,
        cut: 920,
      });
    });
    const offset = i * 4 * beat + (ch ? 0.146 : 0.03);
    const bell = pitch(chord[3] + 12);
    t.bell(offset, bell, 2.4, ch === i % 2 ? 0.364 : 0.152);
    if (i % 3 !== 0) t.bell(offset + beat * 2.5, bell * 0.749, 1.9, 0.119);
  });
}

function reed(t: Track) {
  // Leave rests between the low call and its high answer.
  const calls = [
    [1.5, 14, 1.74],
    [3.5, 19, 0.51],
    [4.2, 21, 2.29],
    [7, 26, 1.13],
    [9.5, 24, 1.42],
    [14, 19, 0.81],
    [15, 17, 0.75],
    [16, 14, 3.12],
    [23, 9, 1.91],
    [25, 12, 0.55],
    [26, 14, 2.31],
    [31.5, 26, 0.63],
    [32.5, 31, 0.58],
    [33.25, 33, 1.78],
    [36, 26, 1.65],
    [42, 24, 0.71],
    [43, 21, 1.78],
    [48, 17, 1.91],
    [50.75, 19, 0.88],
    [51.75, 21, 2.47],
    [56.25, 19, 1.34],
    [58, 14, 2.93],
  ];
  for (const [start, n, span] of calls) {
    const hz = pitch(n),
      length = span * beat;
    const startAt = Math.round(rate * start * beat);
    let air = 0,
      phase = 0;
    const count = Math.round(length * rate);
    for (let j = 0; j < count; j++) {
      const u = j / count,
        time = j / rate;
      const wave = Math.sin(time * 32.1);
      const gain = Math.sin(Math.PI * u) ** 0.72 * (1 + 0.062 * wave);
      phase += ((Math.PI * 2 * hz) / rate) * (1 + 0.005 * wave - 0.018 * Math.exp(-time * 24));
      air += 0.46 * (t.random() * 2 - 1 - air);
      t.data[startAt + j] +=
        gain *
        (Math.sin(phase) + 0.31 * Math.sin(phase * 2) + 0.12 * Math.sin(phase * 3) + 0.32 * air);
    }
  }
}

function taiko(t: Track) {
  for (let i = 0; i < 16; i++) {
    const at = i * beat;
    if (i % 4 !== 3) {
      t.strike(at, 0.53, {
        hz: 136,
        end: 54,
        volume: i % 4 === 0 ? 1 : 0.68,
        noise: 0.8,
        cut: 530,
      });
      t.strike(at, 0.12, { hz: 277, end: 131, volume: 0.49, noise: 1.4, cut: 1730 });
    }
    if (i % 4 !== 1)
      t.strike(at + 0.475, 0.21, { hz: 218, end: 86, volume: 0.47, noise: 1.3, cut: 1200 });
    if (i % 2 === 1)
      t.strike(at + 0.305, 0.143, { hz: 921, end: 684, volume: 0.23, noise: 1.8, cut: 3310 });
    if (i === 7 || i === 15)
      t.strike(at + 0.15, 0.37, { hz: 157, end: 89, volume: 0.79, noise: 1.4, cut: 890 });
  }
}

function fury(t: Track) {
  colors.forEach(([root], i) => {
    const notes = [0, 12, 7, 12, 0, 12, 19, 7];
    notes.forEach((p, j) => {
      const start = (4 * i + j * 0.5) * beat;
      const gain = j % 4 === 0 ? 0.8 : 0.49;
      const hz = pitch(root + p);
      t.strike(start, 0.314, { hz: hz * 1.059, end: hz, volume: gain, attack: 0.011, decay: 3.51 });
      t.strike(start, 0.25, {
        hz: hz * 2.006,
        volume: gain * 0.62,
        attack: 0.01,
        noise: 0.49,
        cut: 1940,
      });
      t.strike(start + 0.056, 0.19, { hz: hz * 3, volume: gain * 0.179 });
    });
  });
}

export type Stem = Exclude<Layer, "rain" | "falls" | "pulse">;
export function score(id: Stem, ch: number) {
  const t = track({ temple: 20, reed: 40, battle: 10, fury: 20 }[id], 771 + ch);
  switch (id) {
    case "temple":
      bowed(t, ch);
      break;
    case "reed":
      reed(t);
      break;
    case "battle":
      taiko(t);
      break;
    case "fury":
      fury(t);
      break;
  }
  t.room(0.135 + 0.012 * ch, 0.29, true);
  t.room(0.319 - 0.016 * ch, 0.2, true);
  return finish(t.data, id === "reed" ? 0.152 : 0.224, true);
}
