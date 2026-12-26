import type { Hull } from "./hull.ts";
import { Model, mix, snow } from "./model.ts";

export function wake(h: Hull) {
  const m = new Model();
  for (const side of [-1, 1]) {
    m.skin("canvas", snow, 21, 4, (u, v) => {
      const t = 0.097 + 0.94 * u;
      const crest = Math.sin(Math.PI * u) * Math.sin(Math.PI * v);
      const x = (0.147 + 0.413 * Math.sqrt(t) + 0.202 * u + 0.133 * v) * h.beam;
      return [side * x, crest * h.height * 0.196, h.length * (0.534 - t * 0.712)];
    });
    for (let i = 0; i < 3; i++) {
      m.skin("canvas", snow, 37, 5, (u, v) => {
        const t = u ** 0.826;
        const offset =
          i === 0
            ? 0.47 * Math.sqrt(t) + 0.83 * t
            : i === 1
              ? 0.519 * Math.sin(t * 2.417) + 0.21 * t
              : 0.44 + t * 1.48;
        const crest =
          0.067 * Math.sin(t * 27 + (v - 0.5) * 3 + i * 2.51) + 0.032 * Math.cos(t * 6.4 - v * 4);
        const width = (0.22 + t * (i === 1 ? 0.847 : 0.581)) * (v - 0.5);
        const x = h.beam * (offset + width + crest * 0.732);
        const z =
          h.length *
          (mix(i === 0 ? 0.467 : i === 1 ? -0.454 : 0.119, i === 1 ? -2.328 : -1.753, u) +
            0.053 * crest);
        return [side * x, 0.041 * Math.sin(Math.PI * v) * Math.sin(Math.PI * u), z];
      });
    }
  }
  return m.mesh();
}
