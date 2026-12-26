import type { Vec3 } from "@crystal/geometry";
import { ramp } from "../solar/frame.ts";
import { offset, platform, ridgeSite, summit } from "./site.ts";
import { line } from "./tram.ts";

export function lights() {
  const cool: Vec3 = [0.08, 0.61, 1],
    warm: Vec3 = [1, 0.34, 0.095];
  function point(position: Vec3, color: Vec3, radius: number) {
    return { type: "point" as const, position, color, radius, intensity: 0 };
  }
  const lamps = [
    point(offset(platform, 35, 6, 0), warm, 47),
    point(offset(summit, -21, 42, 6), cool, 52),
    point(offset(summit, 19, 65, -7), warm, 63),
    point(offset(summit, 27, 29, 19), cool, 39),
    point(offset(summit, -41, 61, 29), warm, 59),
    point(offset(line[0], 0, -4, 0), warm, 25),
    point(offset(line[3], 0, -4, 0), warm, 25),
    point(offset(platform, -7, -13, 0), warm, 41),
    point(offset(platform, 27, -16, 28), cool, 38),
    point(offset(platform, 85, 31, -14), cool, 21),
  ];
  for (const z of [-30, 30]) {
    lamps.push(point(offset(platform, -24, 2.32, z), cool, 21));
    lamps.push(point(offset(platform, 24, 2.32, z), warm, 27));
    lamps.push(point(offset(platform, 52, 10, z * 1.27), warm, 33));
  }
  const visible: typeof lamps = [];
  function update(eye: Vec3, active: number, eclipse: number) {
    visible.length = 0;
    const range = Math.hypot(eye[0] - ridgeSite[0], eye[1] - ridgeSite[1], eye[2] - ridgeSite[2]);
    const fade = 1 - ramp(range, 1700, 2800);
    const strength = fade * (0.071 + 0.21 * active + 0.68 * eclipse ** 4);
    if (fade > 0)
      for (const lamp of lamps) {
        lamp.intensity = strength * lamp.radius ** 2 * 0.44;
        visible.push(lamp);
      }
  }
  return { visible, update };
}
