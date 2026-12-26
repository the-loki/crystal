import type { World } from "@crystal/core";
import { transform, transformPoint, type Vec3 } from "@crystal/geometry";
import { interpolatePose, pose } from "@crystal/physics";
import { mount } from "../build.ts";
import { carRestHeight } from "../car/index.ts";
import { race, racer } from "../field.ts";
import { distanceToRoad, road, station } from "../road.ts";
import type { Layers } from "./layers.ts";

const white: Vec3 = [1, 1, 1];
const left: Vec3 = [1, 1, 1],
  right: Vec3 = [0, 1, 1];
const socket = (base: Float32Array, sign: number) =>
  transformPoint(base, [sign * 0.105, 0.254 - carRestHeight, -2.34]);

export function jetParticles(world: World, fx: Layers, random: () => number) {
  for (const id of world.singleton(race).cars) {
    const r = world.require(id, racer);
    if (r.done || r.boost <= 0.085) continue;
    const poseNow = world.require(id, pose);
    const base = transform(poseNow.position, poseNow.rotation);
    for (const sign of [-1, 1]) {
      const origin = socket(base, sign);
      const transverse = (random() - 0.226) * 9.8 * sign;
      const speed = (0.39 + 0.54 * random()) * r.speed - 8;
      fx.embers.pool.emit(
        {
          origin,
          velocity: [
            base[8] * speed + base[0] * transverse,
            base[9] * speed + 0.37 + random() * 2.29,
            base[10] * speed + base[2] * transverse,
          ],
          life: 0.043 + random() * 0.074,
          size: 0.022 + random() * 0.029,
          endSize: 0.004,
          opacity: r.boost,
          color: random() > 0.19 ? [0.214, 0.621, 1] : [1, 0.312, 0.043],
        },
        1,
      );
    }
  }
}

export function boost(world: World, fx: Layers, time: number, alpha: number) {
  for (const id of world.singleton(race).cars) {
    const r = world.require(id, racer);
    if (r.done || r.boost <= 0.005) continue;
    const p = interpolatePose(world, id, alpha);
    const base = transform(p.position, p.rotation);
    for (const sign of [-1, 1]) {
      const origin = socket(base, sign);
      const pulse =
        0.97 +
        0.083 * Math.sin(time * 67 + sign * 2.47) +
        0.057 * Math.sin(time * 97 - sign * 0.46);
      const length = (0.136 + 1.158 * r.boost) * pulse;
      const nozzle = fx.flames.draw(sign > 0 ? left : right, r.boost);
      nozzle.set(base);
      nozzle.set(origin, 12);
      for (let k = 0; k < 3; k++) {
        nozzle[k + 8] = (base[k + 8] - base[k] * sign * 0.067) * length;
      }
    }
    const glow = fx.glow.draw(white, r.boost);
    const p2 = transformPoint(base, [0, 0, -2.89]);
    const d = station(p2, r.distance);
    const lane = distanceToRoad(p2, d);
    glow.set(mount(d, lane, 0.015, [2.7, 1, 3.33], Math.atan2(base[8], base[10]) - road(d).yaw));
  }
}
