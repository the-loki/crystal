import type { Collider } from "../flight/terrain.ts";
import { dockHulls } from "./docks.ts";
import { contour } from "./loom.ts";
import { relicBoxes } from "./relics.ts";
import { sides, world } from "./yard.ts";

function deck(boxes: Collider[]) {
  for (const [z, w, d] of [
    [0, 61, 27],
    [19.5, 46, 12],
    [-19.5, 46, 12],
    [29.1, 27, 7.2],
    [-29.1, 27, 7.2],
  ]) {
    boxes.push({ center: world(0, -3.121, z), size: [w, 6.242, d] });
  }
  boxes.push({ center: world(0, -3.58, 110), size: [22, 5.65, 155] });
  for (const z of [79, 141]) boxes.push({ center: world(0, -37, z), size: [26, 64, 24] });
  for (const s of sides) {
    for (let i = 0; i < 6; i++)
      boxes.push({
        center: world(13.12 * s, 2.913, 61.513 + i * 19.761),
        size: [2.679, 9.352, 2.853],
      });
  }
}
function power(boxes: Collider[]) {
  boxes.push(
    { center: world(0, -34, 242), size: [138, 106, 122] },
    { center: world(0, 7, 242), size: [64, 22, 156] },
    { center: world(0, 26.83, 242), size: [103, 15.266, 103] },
    { center: world(0, 176, 242), size: [23, 283, 23] },
    { center: world(0, 324, 242), size: [54, 31, 54] },
    { center: world(0, 368, 242), size: [11, 67, 11] },
  );
  for (const s of sides) {
    boxes.push(
      { center: world(87 * s, -49, 262), size: [72, 141, 133] },
      { center: world(112 * s, -32.6, 176), size: [53, 119, 49] },
      { center: world(112 * s, 3, 146), size: [43, 47, 24] },
      { center: world(108 * s, 24, 202), size: [34, 29, 39] },
    );
  }
}

function wing(boxes: Collider[], s: number) {
  const seams = [0, 0.31, 0.75, 1];
  for (let i = 0; i < 11; i++) {
    const t = (i + 0.5) / 11;
    for (let k = 1; k < seams.length; k++) {
      const a = contour(s, seams[k - 1], t);
      const b = contour(s, seams[k], t);
      const dx = b[0] - a[0],
        dz = b[2] - a[2];
      const w = Math.hypot(dx, dz);
      boxes.push({
        center: world(a[0] + dx * 0.5, a[1], a[2] + dz * 0.5),
        size: [w + 4, s < 0 ? 37.6 : 41.5, 12 + 9 * t],
        yaw: Math.atan2(-dz, dx),
      });
    }
  }
}
export function ergColliders(): readonly Collider[] {
  const boxes: Collider[] = [];
  deck(boxes);
  relicBoxes(boxes);
  dockHulls(boxes);
  power(boxes);
  for (const s of sides) wing(boxes, s);
  return boxes;
}
