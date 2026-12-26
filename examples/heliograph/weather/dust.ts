import type { FogVolume } from "@crystal/fog";
import { diggers } from "../quarry/excavator.ts";
import { stackers } from "../quarry/stacker.ts";
import { heaps } from "../quarry/stock.ts";
import { quarrySite } from "../quarry/terrain.ts";

function plume(x: number, y: number, z: number, width: number): FogVolume {
  return {
    shape: {
      type: "capsule",
      a: [x, y, z],
      b: [x + width * 3.3, y + width * 1.56, z - width * 0.82],
      radius: width * 0.42,
    },
    blendRadius: width * 1.42,
    density: 0.00183,
    albedo: [0.91, 0.68, 0.4],
    noise: { scale: [width * 1.82, width * 1.07, width * 1.27], velocity: [8.8, 3.7, -2.27] },
  };
}
export function quarryDust(height: (x: number, z: number) => number) {
  const [cx, , cz] = quarrySite;
  return [
    ...diggers.map(([x, z, yaw, size]) => {
      const reach = 252 * size;
      return plume(
        cx + x + reach * Math.cos(yaw),
        height(cx + x, cz + z) + 23 * size,
        cz + z - reach * Math.sin(yaw),
        size * 64,
      );
    }),
    ...stackers.map(([, , i]) => {
      const [x, z, , h] = heaps[i];
      return plume(cx + x, height(cx + x, cz + z) + h, cz + z, 25 + h * 0.33);
    }),
  ];
}
