import type { Kind } from "./finishes.ts";
import { type Color, type Kit, mix, type Vec3 } from "./kit.ts";

// Stroked lettering on an 8 x 10 grid, mapped onto the receiving panel.
const glyphs: Record<string, number[][]> = {
  A: [
    [0, 0, 3, 10, 5, 10, 8, 0],
    [1, 4, 7, 4],
  ],
  O: [[0, 2, 0, 8, 2, 10, 6, 10, 8, 8, 8, 2, 6, 0, 2, 0, 0, 2]],
  V: [[0, 10, 3, 0, 5, 0, 8, 10]],
  "0": [
    [0, 2, 0, 8, 2, 10, 6, 10, 8, 8, 8, 2, 6, 0, 2, 0, 0, 2],
    [1, 1, 7, 9],
  ],
  "7": [[0, 10, 8, 10, 2, 0]],
  " ": [],
  E: [
    [8, 10, 0, 10, 0, 0, 8, 0],
    [0, 5, 6, 5],
  ],
  I: [[4, 0, 4, 10]],
  L: [[0, 10, 0, 0, 8, 0]],
  N: [[0, 0, 0, 10, 8, 0, 8, 10]],
  S: [[8, 9, 7, 10, 1, 10, 0, 9, 0, 6, 1, 5, 7, 5, 8, 4, 8, 1, 7, 0, 1, 0, 0, 1]],
  T: [
    [0, 10, 8, 10],
    [4, 10, 4, 0],
  ],
};
export function letters(
  kit: Kit,
  kind: Kind,
  text: string,
  map: (u: number, v: number) => Vec3,
  radius: number,
  color: Color,
  subdivide = 1,
) {
  let x = 0;
  const width = (c: string) => (c === "I" ? 3 : 11);
  const span = Array.from(text).reduce((n, c) => n + width(c), 0) - 3;
  for (const char of text) {
    for (const stroke of glyphs[char]) {
      const path: Vec3[] = [];
      for (let i = 0; i < stroke.length; i += 2) {
        for (let step = i ? 1 : subdivide; step <= subdivide; step++) {
          const a = step / subdivide;
          const u = mix(stroke[i - 2] ?? stroke[i], stroke[i], a);
          const v = mix(stroke[i - 1] ?? stroke[i + 1], stroke[i + 1], a);
          path.push(map((x + u - (char === "I" ? 4 : 0)) / span, v * 0.1));
        }
      }
      kit.line(kind, path, radius, color, 6);
    }
    x += width(char);
  }
}
