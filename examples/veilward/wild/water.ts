import { merge, plane, surface, transform } from "@crystal/geometry";
import { spillways } from "../temple/falls.ts";
import { radial, tau, zero } from "../temple/masonry.ts";
import type { Site } from "./site.ts";

// The falling curtains meet the pool about 3.8 metres in front of the chutes.
export const falls = spillways.map(([x, , z, width]) => [x, z - 3.8, width]);
export function reservoir(site: Site) {
  site.add("pool", plane(540, 540), [transform([0, -21, 32])]);
  const foam = surface(53, 10, (u, v) => {
    const swell = 1 + 0.044 * Math.sin(u * tau * 3) + 0.026 * Math.cos(u * tau * 7);
    return radial((v + 0.001) * swell, 0.018 + 0.174 * (1 - v) ** 3, u * tau);
  });
  const spray = merge(
    Array.from({ length: 17 }, (_, i) => {
      const angle = (tau * i) / 17,
        span = 0.463 + 0.112 * Math.sin(angle * 6);
      const height = 0.438 + 0.103 * Math.sin(angle * 4) + 0.061 * Math.cos(angle * 7);
      return {
        mesh: surface(7, 7, (u, v) => {
          const a = angle + (u - 0.5) * span;
          const r =
            0.181 + 0.172 * Math.cos(angle * 5) + 0.596 * v + 0.061 * Math.sin(v * 5.84 + angle);
          return radial(r, v * height - 0.037, a);
        }),
      };
    }),
  );
  const rings: Float32Array[] = [],
    mist: Float32Array[] = [];
  for (const [x, z, width] of falls)
    for (const sign of [-1, 1]) {
      rings.push(transform([sign * x, -20.949, z], zero, [width * 1.471, 1, width * 0.937]));
      mist.push(transform([sign * x, -20.897, z], zero, [width * 1.031, 5.73, width * 0.563]));
    }
  site.add("foam", foam, rings);
  site.add("mist", spray, mist);
}
