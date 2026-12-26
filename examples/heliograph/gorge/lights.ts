import type { Vec3 } from "@crystal/renderer";
import { halfSpan, ramp, sides, world } from "./alignment.ts";
import { track } from "./tram.ts";
import { cliff } from "./weather.ts";

const beacon: Vec3 = [1, 0.338, 0.083];
const arc: Vec3 = [0.323, 0.69, 1];
const work: Vec3 = [1, 0.823, 0.594];

function light(u: number, y: number, v: number, color: Vec3, radius: number, power: number) {
  return {
    lamp: { type: "point" as const, position: world(u, y, v), color, radius, intensity: 0 },
    power,
  };
}
export function lanterns() {
  const fixtures = [
    light(-halfSpan, 514, cliff - 24, arc, 84, 477),
    light(-halfSpan + 61, 461, cliff - 39, beacon, 143, 2851),
    light(-577, 455, -212, arc, 132, 2920),
    light(-635, 529, -293, work, 147, 5120),
  ];
  for (const side of sides) {
    const x = halfSpan * side;
    fixtures.push(
      light(x - 57 * side, 625, -53, arc, 203, 8360),
      light(x + 52 * side, 595, 84, beacon, 192, 6321),
      light(x - 31 * side, 685, 49, work, 144, 2960),
      light(x - 65 * side, 436, -84, work, 175, 6270),
      light(x + 33 * side, 523, -89, beacon, 167, 4680),
      light(x + 31 * side, 467, track + 56, arc, 122, 3734),
      light(side * 685, 514, 0, work, 152, 2386),
      light(side * 372, 517, -6, arc, 192, 3564),
      light(side * 151, 521, 5, beacon, 189, 2927),
      light(side * 198, 423, -52, arc, 184, 2034),
    );
  }
  const activeLights = fixtures.map((f) => f.lamp);
  return (distance: number, active: number) => {
    const strength = (1 - ramp(distance, 2880, 4640)) * (0.223 + 0.58 * active);
    if (!strength) return [];
    for (const { lamp, power } of fixtures) lamp.intensity = power * strength;
    return activeLights;
  };
}
