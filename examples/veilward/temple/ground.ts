import { merge, surface } from "@crystal/geometry";
import { mapStone, type Site } from "./kit.ts";
export const courts = [
  { z: 0, r: 16 },
  { z: 54, r: 20 },
] as const;
export function platform(site: Site) {
  function span(r: number, near: (x: number) => number, far: (x: number) => number) {
    return surface(
      r * 20,
      1,
      (u, v) => {
        const x = (2 * u - 1) * r;
        return [x, 0, v ? near(x) : far(x)];
      },
      [0.79, 0.93, 0.91],
      () => [0, 1, 0],
    );
  }
  const edge = (x: number, r: number) => Math.sqrt(Math.max(0, r * r - x * x));
  const pieces = courts.map(({ z, r }) =>
    span(
      r,
      (x) => z - edge(x, r),
      (x) => z + edge(x, r),
    ),
  );
  pieces.push(
    span(
      6,
      () => -32,
      (x) => -edge(x, 16),
    ),
  );
  pieces.push(
    span(
      6,
      (x) => edge(x, 16),
      (x) => 54 - edge(x, 20),
    ),
  );
  site.add("floor", mapStone(merge(pieces.map((mesh) => ({ mesh }))), 2.94));
}
