import { type Color, transform, type Vec2, type Vec3 } from "@crystal/geometry";
import { coal, Frame, iron, orange, origin, type Site, steel, yaw } from "./frame.ts";

// Bent tube lettering on an eight-by-ten mounting grid.
const strokes: Record<string, Vec2[][]> = {
  H: [
    [
      [0, 0],
      [0, 10],
    ],
    [
      [7, 0],
      [7, 10],
    ],
    [
      [0, 5],
      [7, 5],
    ],
  ],
  E: [
    [
      [7, 10],
      [0, 10],
      [0, 0],
      [7, 0],
    ],
    [
      [0, 5],
      [6, 5],
    ],
  ],
  L: [
    [
      [0, 10],
      [0, 0],
      [7, 0],
    ],
  ],
  I: [
    [
      [3.5, 0],
      [3.5, 10],
    ],
  ],
  O: [
    [
      [1.5, 0],
      [0, 1.5],
      [0, 8.5],
      [1.5, 10],
      [5.5, 10],
      [7, 8.5],
      [7, 1.5],
      [5.5, 0],
      [1.5, 0],
    ],
  ],
  G: [
    [
      [7, 8],
      [5.5, 10],
      [1.5, 10],
      [0, 8.5],
      [0, 1.5],
      [1.5, 0],
      [5.5, 0],
      [7, 1.5],
      [7, 5],
      [3.5, 5],
    ],
  ],
  R: [
    [
      [0, 0],
      [0, 10],
      [5.5, 10],
      [7, 8.5],
      [7, 6],
      [5.5, 4.5],
      [0, 4.5],
    ],
    [
      [3.4, 4.5],
      [7, 0],
    ],
  ],
  A: [
    [
      [0, 0],
      [3, 10],
      [4, 10],
      [7, 0],
    ],
    [
      [1, 3],
      [6, 3],
    ],
  ],
  P: [
    [
      [0, 0],
      [0, 10],
      [5.5, 10],
      [7, 8.5],
      [7, 6],
      [5.5, 4.5],
      [0, 4.5],
    ],
  ],
  "1": [
    [
      [0.8, 7.5],
      [3.5, 10],
      [3.5, 0],
    ],
    [
      [0.5, 0],
      [6.5, 0],
    ],
  ],
  "2": [
    [
      [0, 7.5],
      [0, 8.5],
      [1.5, 10],
      [5.5, 10],
      [7, 8.5],
      [7, 6.5],
      [0, 1],
      [0, 0],
      [7, 0],
    ],
  ],
  "3": [
    [
      [0, 9],
      [1.5, 10],
      [5.5, 10],
      [7, 8.5],
      [7, 6],
      [5, 5],
      [7, 4],
      [7, 1.5],
      [5.5, 0],
      [1.5, 0],
      [0, 1],
    ],
    [
      [2, 5],
      [5, 5],
    ],
  ],
  "7": [
    [
      [0, 10],
      [7, 10],
      [2, 0],
    ],
  ],
  "-": [
    [
      [1, 5],
      [6, 5],
    ],
  ],
};
const lamp: Color = [0.793, 0.921, 0.918, 0.2];
function sign(word: string, scale: number) {
  const f = new Frame(),
    advances = Array.from(word, (c) => (c === "I" ? 5.8 : c === "-" ? 8.67 : 11)),
    units = advances.reduce((sum, n) => sum + n, 0),
    width = (units + 2) * scale;
  f.block([0, 0, 0], [width, 15 * scale, 2.7 * scale], coal, 0.58 * scale);
  let cursor = -units * 0.5;
  for (let i = 0; i < word.length; i++) {
    const x = cursor + advances[i] * 0.5 - 3.5;
    cursor += advances[i];
    for (const line of strokes[word[i] === "0" ? "O" : word[i]]) {
      const points = line.map(([u, v]): Vec3 => [(x + u) * scale, (v - 5) * scale, 1.86 * scale]);
      f.pipe(points, 0.821 * scale, lamp, 6);
    }
  }
  for (const s of [-1, 1]) {
    f.block([0, s * 7.52 * scale, 0], [width + 0.41 * scale, 0.81 * scale, 4.3 * scale], steel);
    f.block(
      [s * (width * 0.5 + 1.37 * scale), 0, 0],
      [3.3 * scale, 16.11 * scale, 4.6 * scale],
      orange,
    );
  }
  return f.finish();
}
export function signs(site: Site) {
  const f = new Frame();
  f.add(sign("HELIOGRAPH", 1.284), [0, 132.17, 1.31]);
  for (const s of [-1, 1]) {
    f.add(sign(s > 0 ? "02" : "01", 1.22), [s * 254.5, 104, 125.1], [-0.281, 0, 0]);
    for (const x of [46, 64]) {
      f.block([s * x, 132, -10.5], [3.69, 8.24, 26.8], iron);
    }
  }
  site.add(f.finish(), [transform(origin, [0, yaw, 0])], 1406);
  const hangar = new Frame();
  hangar.add(sign("HR-07", 0.71), [-198, 40.72, 334.98]);
  for (const s of [-1, 0, 1])
    hangar.add(sign(String(s + 2), 0.381), [-211 + 56 * s, 22.51, 335.67]);
  site.add(hangar.finish(), [transform(origin)], 1406);
}
