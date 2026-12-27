import type { HeightAt } from "../flight/terrain.ts";
import { world } from "./placement.ts";

// The height count follows the descending banks. Gaps are streets and stripped floors.
const streets = [
  [1470, -229, 5, 9, 13, 0, 6, 7, 0, 4, 11, 6],
  [1427, -312, 8, 12, 11, 17, 8, 0, 4, 19, 36, 0, 9, 11, 7, 0, 13],
  [738, -233, 10, 5, 0, 14, 17, 7],
  [1371, -553, 0, 13, 15, 0, 4, 18, 17, 24, 32, 0, 12, 14, 8, 16, 14],
  [1404, -638, 6, 9, 14, 13, 0, 6, 12, 17, 6, 10, 0, 16],
  [1230, -777, 0, 11, 23, 17, 7, 11, 0, 13],
  [356, -673, 10, 5, 0, 17, 0, 13],
  [284, -581, 10, 17, 6, 13, 11, 6, 4, 6],
  [-286, -344, 7, 4, 12, 16, 9, 0, 7, 6],
  [-284, -241, 6, 5, 16, 8],
] as const;
export const pitch = 5.24;
export function blocks(heightAt: HeightAt) {
  const lots = [];
  for (const [row, [start, z, ...levels]] of streets.entries()) {
    for (const [i, n] of levels.entries()) {
      if (!n) continue;
      const u = start - i * 76;
      const v = z + Math.round(9 * Math.sin(u * 0.009 + z));
      const w = 48 + ((i * 9 + row * 11) % 17),
        d = 37 + ((i * 5 + row * 7) % 18);
      let lo = Infinity,
        hi = -Infinity;
      for (const a of [-0.5, 0, 0.5])
        for (const b of [-0.5, 0, 0.5]) {
          const [x, , z] = world(u + a * w, 0, v + b * d);
          const h = heightAt(x, z);
          lo = Math.min(lo, h);
          hi = Math.max(hi, h);
        }
      const base = Math.ceil((hi + 3) / pitch) * pitch;
      const style = (row * 3 + i * 5 + n) % 7;
      lots.push({
        u,
        v,
        w,
        d,
        lo: Math.floor(lo) - 8,
        base,
        n,
        stripped: style % 3 === 1 ? [2, 5, 3][n % 3] : 0,
        top: base + n * pitch,
        style,
        tanks: style === 2 || style === 0,
      });
    }
  }
  return lots;
}
