import type { Vec3 } from "@crystal/geometry";
import { masts } from "./beacon.ts";
import { gantry } from "./crane.ts";
import { sheds, vessels } from "./depot.ts";
import { cargoHeight, freight } from "./freight.ts";
import { rangeMarkers } from "./runway.ts";
import { local, signs } from "./site.ts";
import { tower } from "./tower.ts";
import { sleeve } from "./wind.ts";

export interface PortCollider {
  center: Vec3;
  size: Vec3;
  yaw?: number;
}
export function portColliders(): readonly PortCollider[] {
  const boxes: PortCollider[] = [
    { center: local(0, -0.19, 0), size: [15.8, 0.38, 15.8] },
    { center: local(0, -0.333, 0), size: [144, 0.412, 144] },
    { center: local(0, -0.292, -98.5), size: [23.42, 0.416, 175] },
    { center: local(0, -1.415, -147), size: [23.5, 1.875, 78] },
  ];
  for (const [z, x, k] of rangeMarkers)
    for (const side of signs) {
      boxes.push({
        center: local((x + 0.34 * k) * side, 2.17 * k, z),
        size: [2.29 * k, 4.75 * k, 3.36 * k],
      });
      boxes.push({
        center: local((x + 1.22 * k) * side, 7.41 * k, z),
        size: [1.55 * k, 6.86 * k, 2.07 * k],
      });
    }
  const [x, z] = tower;
  boxes.push(
    { center: local(x, 2.61, z), size: [25.51, 5.543, 20.42] },
    { center: local(x - 1, 7.275, z), size: [18.481, 3.873, 13.72] },
    { center: local(x - 0.85, 13.71, z), size: [8.81, 10.03, 9.34] },
    { center: local(x + 1.47, 22.09, z), size: [16.575, 6.093, 12.91] },
    { center: local(x - 0.67, 28.161, z), size: [6.17, 6.33, 6.17] },
  );
  freightHulls(boxes);
  for (const [x, z] of masts) boxes.push({ center: local(x, 3.74, z), size: [0.429, 7.646, 0.42] });
  boxes.push(
    { center: local(sleeve[0], 4.51, sleeve[1]), size: [0.276, 9.39, 0.276] },
    { center: local(0, -0.333, 76.37), size: [118.46, 0.412, 8.73] },
    { center: local(0, -0.333, -76.37), size: [118.46, 0.412, 8.73] },
  );
  for (const e of signs)
    boxes.push(
      { center: local(e * 21.981, 4.416, 54), size: [3.931, 9.248, 37.424] },
      { center: local(e * 19.311, 5.839, 54), size: [1.928, 0.427, 37.136] },
      { center: local(e * 73.22, -0.333, 0), size: [2.44, 0.412, 130.51] },
    );
  for (const [x, z] of sheds)
    boxes.push({ center: local(x, 4.45, z), size: [22.116, 9.411, 41.313] });
  for (const [x, z] of vessels)
    boxes.push({ center: local(x, 3.899, z), size: [5.913, 6.141, 15.575] });
  boxes.push({ center: local(0, 19.671, 54), size: [27.546, 3.218, 52.216] });
  for (const e of signs) {
    boxes.push(
      { center: local(26.147 * e, 6.11, 54), size: [4.49, 12.819, 47.74] },
      { center: local(17.87 * e, 16.863, 54), size: [8.881, 3.717, 52.321] },
      { center: local(23.796 * e, 14.132, 54), size: [5.14, 4.171, 52.172] },
      { center: local(0, 15.347, 54 + e * 23.391), size: [33.421, 5.251, 3.873] },
    );
    for (const v of signs)
      boxes.push({
        center: local(e * 20.833, 6.743, 54 + v * 22.547),
        size: [15.478, 13.87, 6.592],
      });
  }
  return boxes;
}
function freightHulls(boxes: PortCollider[]) {
  for (const [x, z, n, k] of freight) {
    const span = (n - 1) * 2.763,
      h = k * cargoHeight;
    boxes.push({
      center: local(x + span * 0.5, h * 0.5 - 0.127, z),
      size: [span + 2.431, h, 6.08],
    });
  }
  const [x, z] = gantry;
  for (const s of signs) {
    boxes.push(
      { center: local(x + 15.58 * s, 1.39, z), size: [1.86, 2.69, 19.04] },
      { center: local(x + 2.09, 15.944, z + 3.14 * s), size: [43.923, 2.423, 1.52] },
      { center: local(x + 15.58 * s, 14.561, z), size: [1.94, 1.916, 10.416] },
    );
    for (const e of signs) {
      boxes.push({ center: local(x + 15.58 * s, 5.32, z + 5.811 * e), size: [1.297, 5.93, 3.673] });
      boxes.push({
        center: local(x + 15.58 * s, 11.44, z + 4.164 * e),
        size: [1.319, 6.516, 2.651],
      });
    }
  }
  boxes.push({ center: local(x + 20.47, 16.61, z), size: [5.715, 3.247, 9.25] });
}
