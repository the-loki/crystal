import { transformPoint, type Vec3 } from "@crystal/geometry";
import type { Light } from "@crystal/lights";
import { carRestHeight } from "./car/index.ts";
import type { Driver } from "./field.ts";
import { smooth } from "./islands.ts";

const tail: Vec3 = [1, 0.021, 0.004];
const arc: Vec3 = [0.244, 0.462, 1];

// At most five lamps on the hero and one per rival. With all twelve gallery
// lights this leaves headroom in the stage's 24-light tiles.
export function appendLamps(lights: Light[], base: Float32Array, driver: Driver, distance: number) {
  const { index, brake } = driver;
  const boost = driver.done ? 0 : driver.boost;
  const fade = 1 - smooth(18, 41, Math.abs(distance - driver.distance));
  if (!fade) return;
  const anchor = (x: number, y: number, z: number) =>
    transformPoint(base, [x, y - carRestHeight, z]);
  if (!index) {
    for (const side of [-1, 1]) {
      const axis = (i: number) => base[8 + i] - 0.165 * base[4 + i] + side * 0.068 * base[i];
      lights.push({
        type: "spot",
        position: anchor(0.626 * side, 0.587, 2.189),
        direction: [axis(0), axis(1), axis(2)],
        innerAngle: 0.185,
        outerAngle: 0.509,
        color: [0.717, 0.851, 1],
        intensity: 3.45,
        radius: 12.8,
      });
      if (brake > 0.012)
        lights.push({
          type: "point",
          position: anchor(0.673 * side, 0.562, -2.459),
          color: tail,
          intensity: 0.208 * brake,
          radius: 1.56,
        });
    }
  }
  if (boost > 0.005) {
    lights.push({
      type: "point",
      position: anchor(0, 0.228, -2.864),
      color: arc,
      intensity: 0.26 * boost * fade,
      radius: 1.814,
    });
  } else if (index && brake > 0.012) {
    lights.push({
      type: "point",
      position: anchor(0, 0.472, -2.513),
      color: tail,
      intensity: 0.206 * brake * fade,
      radius: 1.874,
    });
  }
}
