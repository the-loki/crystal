import { transformPoint, type Vec3 } from "@crystal/geometry";
import { sides } from "./draft.ts";
import { shore } from "./pond.ts";
import type { Yard } from "./yard.ts";

export interface WorkLight {
  type: "spot";
  position: Vec3;
  direction: Vec3;
  color: Vec3;
  intensity: number;
  radius: number;
  innerAngle: number;
  outerAngle: number;
}
type Fixture = WorkLight & { rated: number };
const sodium: Vec3 = [1, 0.449, 0.151];
const arc: Vec3 = [0.481, 0.81, 1];

export class WorkLights {
  private readonly candidates: Fixture[] = [];
  private readonly list: Fixture[] = [];
  private readonly distance = new Float64Array(12);
  add(position: Vec3, direction: Vec3, color: Vec3, intensity: number, radius: number) {
    this.candidates.push({
      type: "spot",
      position,
      direction,
      color,
      intensity,
      rated: intensity,
      radius,
      innerAngle: 0.26,
      outerAngle: 0.981,
    });
  }
  street([x, y, z]: Vec3, side: number) {
    this.add([x, y + 22.09, z - side * 5.94], [0, -1, -side * 0.313], arc, 1160, 86);
  }
  select([x, y, z]: Vec3) {
    this.list.length = 0;
    let fringe = 1380 ** 2;
    for (const lamp of this.candidates) {
      const [px, py, pz] = lamp.position;
      const range = (px - x) ** 2 + (py - y) ** 2 + (pz - z) ** 2;
      if (range >= 1380 ** 2) continue;
      let i = this.list.length;
      if (i === 12) {
        fringe = Math.min(fringe, Math.max(this.distance[11], range));
        if (range >= this.distance[11]) continue;
      }
      while (i && this.distance[i - 1] > range) {
        if (i < 12) {
          this.distance[i] = this.distance[i - 1];
          this.list[i] = this.list[i - 1];
        }
        i--;
      }
      this.list[i] = lamp;
      this.distance[i] = range;
    }
    const edge = Math.sqrt(fringe);
    const blend = Math.min(118, Math.max(18, edge * 0.126));
    for (let i = 0; i < this.list.length; i++) {
      const t = Math.min(1, Math.max(0.005, (edge - Math.sqrt(this.distance[i])) / blend));
      const light = this.list[i];
      light.intensity = light.rated * t * t * (3 - 2 * t);
    }
  }
  values(): readonly WorkLight[] {
    return this.list;
  }
  destroy() {
    this.candidates.length = this.list.length = 0;
  }
}

export function floodlights(
  yard: Yard,
  bodies: readonly { model: Float32Array }[],
  diggers: readonly (readonly number[])[],
) {
  for (const [i, { model }] of bodies.entries()) {
    const [, , yaw, k] = diggers[i];
    const x = Math.cos(yaw),
      z = -Math.sin(yaw);
    for (const s of sides) {
      const p = transformPoint(model, [188.16, 83.41, 28.37 * s]);
      yard.lamps.add(p, [x - 0.18 * s * z, -0.54, z + 0.18 * s * x], arc, 8160 * k * k, 146 * k);
      yard.lamps.add(
        transformPoint(model, [23.8, 37, 43.62 * s]),
        [-z * s, -1, x * s],
        sodium,
        1730 * k * k,
        104 * k,
      );
      yard.lamps.add(
        transformPoint(model, [-182, 79, 31.39 * s]),
        [-z * s * 0.35, -1, x * s * 0.35],
        sodium,
        3390 * k * k,
        124 * k,
      );
    }
  }
  for (const s of sides) {
    const [x, y, z] = yard.ground(-202 + s * 8.61, 127 + 23 * s);
    yard.lamps.add([x, y + 107, z], [0, -1, 0.41 * s], sodium, 4180, 152);
  }
  const [x, y, z] = yard.ground(...shore(282, 201));
  yard.lamps.add([x, y + 31, z], [0.114, -1, 0.86], sodium, 1960, 103);
}
