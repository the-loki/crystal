import { transformPoint, type Vec3 } from "@crystal/geometry";
import { gantry, sights } from "./apron.ts";
import { towers } from "./cooling.ts";
import { instruments } from "./domes.ts";
import { receiver } from "./field.ts";
import { origin, polar, ramp, solarSite, tau, type Update, yaw } from "./frame.ts";

const arc: Vec3 = [0.32, 0.68, 1];
const lamp: Vec3 = [1, 0.498, 0.19];
const ice: Vec3 = [0.088, 0.795, 1];
const white: Vec3 = [1, 0.844, 0.638];

function worklight(position: Vec3, color: Vec3, radius: number, power: number) {
  return { lamp: { type: "point" as const, position, color, radius, intensity: 0 }, power };
}
function offset([x, y, z]: Vec3, u: number, v: number, w: number): Vec3 {
  return [x + u, y + v, z + w];
}
function distance(a: Vec3, b: Vec3) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function serviceLights() {
  const row = [
    worklight(offset(solarSite, 0, 11, -19), ice, 64, 512),
    worklight(offset(solarSite, 25, -24, 32), lamp, 83, 1270),
    worklight(offset(solarSite, -19, -15, 44), arc, 65, 333),
    worklight(offset(origin, -196, 35, 380), white, 136, 3800),
    worklight(offset(origin, gantry.x + gantry.lift - 7, 24, gantry.z + 10), arc, 63, 846),
    worklight(offset(origin, sights[0][0] - 8, 14, sights[0][1] + 9), white, 47, 534),
    worklight(offset(origin, 177, 76, 367), arc, 164, 4700),
    worklight(offset(origin, 309, 81, 310), lamp, 110, 1560),

    worklight(offset(origin, -478, 79, -176), white, 196, 5800),
  ];
  for (const [x, z, k] of towers)
    row.push(worklight(offset(origin, x + 11, 88 * k, z + 59 * k), arc, 134 * k, 3360 * k * k));
  for (const { pivot, scale: k } of instruments)
    row.push(worklight(offset(pivot, -52 * k, 64 * k, 111 * k), white, 182 * k, 8510 * k * k));
  return row;
}

export function floodlights(axis: Float32Array) {
  const seats = Array.from({ length: 8 }, (_, j) => polar(131, ((j + 0.5) * tau) / 8, 92));
  const fixed = seats.map((pos, i) =>
    worklight(pos, i % 4 === 1 || i % 4 === 2 ? lamp : arc, 165, 5030),
  );
  fixed.push(
    worklight(offset(receiver, 38, 10, 42), lamp, 181, 7330),
    worklight(offset(origin, -73, 488, -149), arc, 245, 11620),
  );
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  for (const side of [-1, 1]) {
    const local = (x: number, y: number, z: number) =>
      offset(origin, side * x * c + z * s, y, z * c - side * x * s);
    fixed.push(
      worklight(local(235, 332, 114), white, 203, 12000),
      worklight(local(293, 185, 145), arc, 212, 12900),
      worklight(local(217, 39, 176), lamp, 191, 7110),
      worklight(local(213, 296, -119), lamp, 218, 16300),
      worklight(local(112, 104, 55), arc, 163, 7380),
    );
  }
  const ranked = serviceLights().map((item) => ({ item, distance: 0 }));
  const visible: (typeof fixed)[number]["lamp"][] = [];
  const update: Update = (eye, _, active, eclipse) => {
    visible.length = 0;
    const fade = 1 - ramp(distance(eye, origin), 3200, 4900);
    if (!fade) return;
    const power =
      fade * (0.018 + 0.062 * active + (0.179 + 0.403 * active) * ramp(eclipse, 0.53, 0.999));
    for (const [i, pos] of seats.entries()) fixed[i].lamp.position = transformPoint(axis, pos);
    // Wide shots keep the whole aperture lit. Cross-fade nearby task lamps at the budget boundary.
    for (const item of fixed) {
      item.lamp.intensity = power * item.power;
      visible.push(item.lamp);
    }
    for (const entry of ranked) entry.distance = distance(eye, entry.item.lamp.position);
    ranked.sort((a, b) => a.distance - b.distance);
    const cutoff = ranked[10].distance;
    for (let i = 0; i < 10; i++) {
      const entry = ranked[i];
      const strength = ramp(cutoff - entry.distance, 0, 102);
      if (strength === 0) continue;
      entry.item.lamp.intensity = entry.item.power * strength * power;
      visible.push(entry.item.lamp);
    }
  };
  return { update, visible };
}
