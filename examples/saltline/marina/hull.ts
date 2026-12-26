import { type Color, chrome, type Model, milk, mix, path, seal, type Vec3, wood } from "./model.ts";

export interface Hull {
  length: number;
  beam: number;
  height: number;
}
export const flagshipHull: Hull = { length: 42, beam: 8.62, height: 3.18 };
export const racer: Hull = { length: 16.24, beam: 4.24, height: 1.45 };
export const launchHull: Hull = { length: 10.1, beam: 3.07, height: 1.15 };

export function gunwale(h: Hull, u: number, side: number, offset = 0): Vec3 {
  const x = 0.5 * h.beam * (0.882 + 0.134 * Math.sin(3.911 * u)) * Math.sqrt(1 - 0.999 * u ** 5);
  const y = h.height * (0.845 + 0.348 * u ** 4 + 0.042 * Math.cos(Math.PI * u));
  return [x * side, y + offset, h.length * (u - 0.5)];
}

function panel(h: Hull, u: number, v: number, side: number): Vec3 {
  const [x, y, z] = gunwale(h, u, side);
  const bilge = (1 - v) ** 3;
  return [
    x * (0.977 + 0.023 * v - 0.491 * bilge),
    mix(-0.57 * h.height, y, v),
    z - h.height * (1 - v) * (u ** 5 * 0.49 + 0.132),
  ];
}
export function hull(m: Model, h: Hull, paint: Color, n = 28) {
  for (const side of [-1, 1]) {
    m.skin("enamel", paint, n, 7, (u, v) => panel(h, u, v, side));
    m.skin("plank", wood, n, 3, (u, v) => gunwale(h, u, v * side));
    for (const a of [0, 1]) {
      m.skin("enamel", paint, 1, 7, (u, v) => panel(h, a, v, u * side));
      if (a === 1)
        m.line(
          "metal",
          chrome,
          path(5, (v) => panel(h, 1, v, side)),
          0.011 * h.height,
        );
    }
    m.line(
      "enamel",
      milk,
      path(n, (u) => gunwale(h, u, side)),
      h.height * 0.034,
    );
    for (const [v, r, color] of [
      [0.398, 0.019, milk],
      [0.854, 0.014, seal],
    ] as const) {
      m.line(
        "enamel",
        color,
        path(n, (u) => panel(h, u, v, side)),
        h.height * r,
      );
    }
  }
}

export function rail(
  m: Model,
  h: Hull,
  a: number,
  b: number,
  count: number,
  high: number,
  r: number,
) {
  for (const side of [-1, 1]) {
    const at = (u: number, l: number) => gunwale(h, mix(a, b, u), side * 0.963, l * high);
    for (let i = 0; i <= count; i++)
      m.line("metal", chrome, [at(i / count, 0), at(i / count, 1)], r);
    for (const l of [0.47, 1])
      m.line(
        "metal",
        chrome,
        path(count * 2, (u) => at(u, l)),
        l * r * 1.28,
      );
  }
}
