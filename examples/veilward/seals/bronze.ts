import { surface, type Vec3 } from "@crystal/geometry";
import {
  alloy,
  amber,
  copper,
  curve,
  dark,
  diamond,
  flame,
  Mason,
  oldGold,
  patina,
  plate,
  tau,
} from "../temple/masonry.ts";

export const height = 1.53;
export const reach = 6.34;

// Local +Z is the engraved face, facing the approaching swordsman.
export function wing() {
  const b = new Mason();
  const arc = curve([0.41, 1.71, 0], [3.38, 1.03, 0], [6.49, 2.46, 0]);
  const lower = curve([0.37, 1.27, 0], [2.35, 0.27, 0], [6.49, 1.67, 0]);
  const tip = (t: number, z: number): Vec3 => {
    const [x, y] = arc(t);
    return [x, y, z];
  };
  b.trace(arc, 0.096, dark, 22, 8);
  b.trace((t) => tip(t, 0.089), 0.037, oldGold, 22, 6);
  b.trace((t) => tip(t, 0.126), 0.012, amber, 22, 5);
  b.trace(lower, 0.046, alloy, 17, 7);
  b.trace(
    (t) => {
      const [x, y] = lower(t);
      return [x, y + 0.015, 0.043];
    },
    0.012,
    amber,
    17,
    5,
  );
  b.wire(
    [
      [0.48, 1.713, 0],
      [0.357, 1.54, 0],
      [0.396, 1.274, 0],
    ],
    0.066,
    oldGold,
    7,
  );
  for (let i = 0; i < 7; i++) {
    const t = (i + 0.28) / 7.6;
    const [x, y] = arc(t);
    const [a, h] = arc(t + 0.19);
    const rise = 0.409 + 0.343 * t;
    plate(
      b,
      [
        [x, y],
        [x + 0.411, y + 0.17],
        [a, h + rise],
        [a - 0.37, h + 0.09],
        [x + 0.15, y - 0.067],
      ],
      0.055,
      0.128,
      i % 2 ? alloy : patina,
      oldGold,
    );
    b.wire(
      [
        [x + 0.16, y + 0.055, 0.068],
        [x + 0.377, y + 0.136, 0.068],
        [a - 0.16, h + rise - 0.139, 0.066],
      ],
      (t) => 0.018 - 0.012 * t,
      oldGold,
      5,
    );
    const [u, v] = lower(t);
    b.wire(
      [
        [u, v, 0],
        [x + 0.076, y, 0],
        [x + 0.156, y + 0.024, 0],
      ],
      0.026,
      copper,
      6,
    );
    const cy = v + (y - v) * 0.49;
    diamond(b, [x, cy, 0.063], 0.105, 0.232, patina, copper);
    diamond(b, [x, cy, 0.089], 0.038, 0.107, amber, oldGold);
    // Folded marks repeat the two forks of the temple's larger clock.
    if (i > 0 && i < 6) {
      const [rx, ry] = arc(t + 0.063);
      const [, by] = lower(t + 0.063);
      const my = (ry + by) * 0.5;
      const flip = i % 2 ? 1 : -1;
      b.wire(
        [
          [rx - 0.106, my + 0.127 * flip, 0],
          [rx - 0.106, my - 0.02 * flip, 0],
          [rx, my - 0.107 * flip, 0],
          [rx + 0.106, my - 0.02 * flip, 0],
          [rx + 0.106, my + 0.127 * flip, 0],
        ],
        0.014,
        amber,
        5,
      );
      b.wire(
        [
          [rx - 0.066, my + 0.035 * flip, 0],
          [rx, my + 0.094 * flip, 0],
          [rx, my + 0.246 * flip, 0],
        ],
        0.013,
        oldGold,
        5,
      );
    }
    if (i % 2 === 0) {
      b.wire(
        [
          [u, v, 0],
          [u, v - 0.296, 0],
        ],
        0.017,
        oldGold,
        6,
      );
      diamond(b, [u, v - 0.327, 0.034], 0.058, 0.136, amber, alloy);
    }
  }
  for (const x of [1.07, 5.82, 6.19]) {
    const y = x > 4 ? 2.056 : 1.341;
    diamond(b, [x, y, 0.131], 0.274, 0.576, dark, oldGold);
    diamond(b, [x, y, 0.176], 0.191, 0.412, copper, alloy);
    diamond(b, [x, y, 0.208], 0.123, 0.321, patina, oldGold);
    diamond(b, [x, y, 0.23], 0.056, 0.18, flame, amber);
  }
  return b.finish();
}

export function lock() {
  const b = new Mason();
  const point = (a: number, r: number, z: number): Vec3 => [r * Math.sin(a), r * Math.cos(a), z];
  b.halo([0, 0, 0], 0.663, 0.049, alloy);
  b.halo([0, 0, 0.049], 0.659, 0.011, amber);
  b.halo([0, 0, 0.011], 0.473, 0.031, oldGold);
  b.halo([0, 0, 0.042], 0.428, 0.009, flame);
  for (let i = 0; i < 16; i++) {
    const a = (tau * i) / 16;
    const r = i % 4 === 0 ? 0.948 : i % 2 === 0 ? 0.816 : 0.715;
    const p = point(a, r, 0),
      q = point(a - 0.126, 0.607, 0),
      u = point(a + 0.129, 0.607, 0);
    plate(
      b,
      [
        [p[0], p[1]],
        [q[0], q[1]],
        [Math.sin(a) * 0.49, Math.cos(a) * 0.49],
        [u[0], u[1]],
      ],
      0.061,
      0.142,
      i % 2 ? copper : patina,
      oldGold,
    );
    b.wire(
      [point(a - 0.029, 0.569, 0.073), point(a + 0.03, 0.596, 0.073), point(a, r - 0.048, 0.073)],
      0.011,
      amber,
      5,
    );
    b.wire(
      [
        point(a + 0.146, 0.531, 0.033),
        point(a + 0.159, 0.592, 0.033),
        point(a + 0.211, 0.579, 0.033),
      ],
      0.012,
      oldGold,
      5,
    );
    if (i % 4 === 0) b.wire([point(a, 0.488, 0.036), point(a, 0.124, 0.046)], 0.024, copper, 6);
  }
  for (const side of [-1, 1]) {
    const path = curve([0, 0.407, 0.042], [side * 0.524, 0, 0.081], [0, -0.407, 0.042]);
    b.trace(path, 0.043, patina, 13, 7);
    b.trace(
      (t) => {
        const [x, y, z] = path(t);
        return [x, y, z + 0.044];
      },
      0.014,
      amber,
      13,
      5,
    );
  }
  diamond(b, [0, 0, 0.113], 0.199, 0.366, copper, oldGold);
  diamond(b, [0, 0, 0.153], 0.144, 0.311, dark, amber);
  diamond(b, [0, 0, 0.186], 0.067, 0.22, flame, oldGold);
  return b.finish();
}

export function field() {
  const b = new Mason();
  b.add(surface(1, 1, (u, v) => [(u * 2 - 1) * 6.1, v * 2.32, 0], [1, 1, 1, 1]));
  b.add(surface(1, 1, (u, v) => [(u * 2 - 1) * 6.1, 0.031, (v - 0.5) * 1.1], [1, 1, 1, 0.5]));
  return b.finish();
}
