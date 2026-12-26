import { transformPoint, type Vec3 } from "@crystal/geometry";
import type { Instance } from "@crystal/renderer";
import { berth, gate, harbor, type Landing, mast, ramp, sides, zero } from "./routes.ts";
import { roadside } from "./wayside.ts";

const glow: Vec3 = [1, 0.294, 0.047],
  ice: Vec3 = [0.165, 0.663, 1],
  white: Vec3 = [1, 0.821, 0.636];
function lamp(position: Vec3, color: Vec3, radius: number) {
  return { type: "point" as const, position, color, intensity: 0, radius };
}
function station([x, , z]: Vec3, u: number, y: number, v: number): Vec3 {
  return [x + u, y, z + v];
}
function distance(eye: Vec3, p: Vec3) {
  const dx = eye[0] - p[0],
    dy = eye[1] - p[1],
    dz = eye[2] - p[2];
  return dx * dx + dy * dy + dz * dz;
}

function fixtures(yard: Landing) {
  const effects = [
    lamp(berth(241, -84, -11), ice, 94),
    lamp(berth(163, -167, 19), glow, 152),
    lamp(berth(305, 47, 24), white, 127),
    lamp(berth(-252, 94, 20), glow, 152),
    lamp(berth(-116, -289, 86), ice, 115),
    lamp(berth(22, -312, -80), white, 113),
    lamp(station(harbor, 79, 151, 121), glow, 127),
    lamp(station(harbor, 84, 52, 279), ice, 142),
    lamp(station(harbor, 61, 62, 373), glow, 125),
    lamp(station(harbor, -86, 95, 28), ice, 144),
    lamp(station(harbor, -108, 162, 22), white, 91),
    lamp(station(harbor, 0, 143, 0), ice, 104),
    lamp(station(harbor, -6, 47, -51), glow, 108),
    lamp(station(mast, 0, 173, -79), glow, 86),
    lamp(station(mast, -32, 162, 84), ice, 109),
    lamp(station(mast, 11, 69, 0), white, 94),
    lamp(station(mast, 51, 222, -14), white, 94),
  ];
  for (const d of sides) {
    effects.push(
      lamp(berth(119, 34, 129 * d), white, 162),
      lamp(berth(223, -18, 108 * d), glow, 126),
      lamp(berth(-82, 26, 137 * d), ice, 161),
      lamp(berth(-186, -106, 84 * d), glow, 111),
      lamp(berth(-49, -121, 67 * d), white, 118),
      lamp(berth(95, -188, 51 * d), ice, 127),
      lamp(station(gate, 51 * d, 378, 57), ice, 103),
      lamp(station(gate, 51 * d, 379, -56), ice, 101),
      lamp(station(gate, 107 * d, 479, 27), glow, 119),
      lamp(station(gate, 154 * d, 406, 38), white, 92),
      lamp(station(gate, -20 * d, 304, 54 * d), glow, 107),
      lamp(station(harbor, 38 * d, 126, 33), glow, 101),
    );
  }
  const { camps, buoys } = roadside(yard.heightAt, yard.allows);
  for (const { x, y, z } of camps) effects.push(lamp([x, y + 48, z], ice, 126));
  for (const [x, z] of buoys) effects.push(lamp([x, 13, z], glow, 38));
  return effects;
}

export function navigation(yard: Landing) {
  const lights = fixtures(yard);
  const jets = Array.from({ length: 4 }, () => lamp(zero, ice, 51));
  const visible: typeof lights = [];
  const update = (eye: Vec3, active: number, eclipse: number, planes: readonly Instance[]) => {
    visible.length = 0;
    const power = 0.033 + 0.068 * active + 0.704 * ramp(eclipse, 0.38, 0.985);
    for (const bulb of lights) {
      const d2 = distance(eye, bulb.position);
      const reach = bulb.radius < 60 ? 900 : 2430;
      if (d2 > reach * reach) continue;
      const intensity = 1 - ramp(d2, (reach * 0.61) ** 2, reach ** 2);
      bulb.intensity = power * intensity * 0.232 * bulb.radius ** 2;
      if (bulb.intensity > 0) visible.push(bulb);
    }
    let j = 0;
    for (const { model } of planes) {
      if (j >= jets.length) break;
      const tail = transformPoint(model, [0, -2, -22]);
      const d2 = distance(eye, tail);
      if (d2 > 680 ** 2) continue;
      const jet = jets[j++];
      jet.position = tail;
      jet.intensity = power * 237 * (1 - ramp(d2, 380 ** 2, 680 ** 2));
      if (jet.intensity > 0) visible.push(jet);
    }
  };
  return { update, visible };
}
