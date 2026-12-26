import type { Vec3 } from "@crystal/geometry";
import { ramp } from "../solar/frame.ts";
import { masts } from "./beacon.ts";
import { local, signs } from "./site.ts";

const copper: Vec3 = [1, 0.531, 0.26];
const blue: Vec3 = [0.373, 0.687, 1];
const pearl: Vec3 = [1, 0.81, 0.596];
function task(
  position: Vec3,
  direction: Vec3,
  color: Vec3,
  radius: number,
  cd: number,
  day: number,
) {
  return {
    lamp: {
      position,
      direction,
      color,
      radius,
      intensity: 0,
      type: "spot" as const,
      innerAngle: 0.35,
      outerAngle: 0.999,
    },
    cd,
    day,
  };
}
export function lighting() {
  const all = [
    task(local(0, 12.5, 28.557), [0, -1, -0.58], blue, 39, 367, 0.36),
    task(local(0, 12.5, 79.16), [0, -1, 0.64], blue, 41, 433, 0.34),
    task(local(-43, 4.221, -39.54), [0, -1, 0.621], copper, 16, 61, 0.52),
    task(local(-42.183, 9.38, -43.823), [0, 0.73, -0.481], blue, 28, 186, 0.18),
    task(local(46.41, 14.365, -44.3), [0, -1, -0.27], pearl, 41, 465, 0.49),
  ];
  for (const s of signs) {
    for (const z of [41.961, 64.57])
      all.push(task(local(10.3 * s, 14.717, z), [-0.461 * s, -1, 0.017], pearl, 38, 726, 0.742));
    for (const z of [39.182, 56.341, 68.112])
      all.push(task(local(19.6 * s, 4.117, z), [-0.581 * s, -1, 0.013], blue, 15, 67, 0.71));
    all.push(task(local(14.869 * s, 4.61, -37), [-0.53 * s, -1, 0.24], blue, 22, 61, 0.13));
  }
  for (const [x, z] of masts)
    all.push(
      task(
        local(x * 0.959, 7.111, z * 0.959),
        [-x, -6.23, -z],
        x < 0 ? blue : pearl,
        33.5,
        x < 0 ? 154 : 271,
        0.461,
      ),
    );
  const visible: (typeof all)[number]["lamp"][] = [];
  function update(distance: number, eclipse: number) {
    visible.length = 0;
    const weight = 1 - ramp(distance, 541, 861);
    if (!weight) return;
    const k = ramp(eclipse, 0.376, 0.988);
    for (const { lamp, cd, day } of all) {
      lamp.intensity = cd * weight * (day + (1 - day) * k);
      visible.push(lamp);
    }
  }
  return {
    update,
    values: () => visible,
    destroy: () => {
      all.length = 0;
      visible.length = 0;
    },
  };
}
