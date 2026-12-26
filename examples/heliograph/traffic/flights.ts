import type { Vec3 } from "@crystal/geometry";
import { airframe } from "../flight/attitude.ts";
import { tau } from "./routes.ts";

export const lanes = [
  {
    id: "courier",
    origin: [2850, 422, 6700],
    u: [1360, 450],
    v: [-200, 1000],
    slope: 0.188,
    seconds: 88,
    phase: 1.145,
    planes: 3,
  },
  {
    id: "inlet",
    origin: [1570, 266, 2730],
    u: [1780, 140],
    v: [-130, 1150],
    slope: -0.012,
    seconds: 110,
    phase: 0.39,
    planes: 3,
  },
  {
    id: "salt",
    origin: [6800, 250, 6310],
    u: [810, 1230],
    v: [-681, 447],
    slope: 0.026,
    seconds: 95,
    phase: 0.38,
    planes: 2,
  },
  {
    id: "north",
    origin: [-3330, 636, -3730],
    u: [1510, -264],
    v: [156, 1420],
    slope: -0.042,
    seconds: 111,
    phase: 1.48,
    planes: 3,
  },
  {
    id: "tide",
    origin: [7580, 314, 0],
    u: [1337, 472],
    v: [-388, 1180],
    slope: 0.071,
    seconds: 89,
    phase: 2.13,
    planes: 2,
  },
  {
    id: "haul",
    origin: [-8460, 1176, 1330],
    u: [1088, 255],
    v: [-400, 1590],
    slope: -0.031,
    seconds: 111,
    phase: -0.84,
    planes: 4,
  },
  {
    id: "summit",
    origin: [12500, 2420, 4375],
    u: [1180, 171],
    v: [-284, 1834],
    slope: -0.12,
    seconds: 101,
    phase: -2,
    planes: 3,
  },
] as const;

// Offset each wing along the same curve so the formation holds through the bends.
export function courierAt(route: (typeof lanes)[number], time: number, wing = 0) {
  const { origin, u, v, slope, seconds, phase } = route;
  const omega = tau / seconds;
  const a = phase + omega * (time - [0, 0.95, 1.27, 2.23][wing]);
  const c = Math.cos(a),
    s = Math.sin(a);
  const x = u[0] * c + v[0] * s,
    z = u[1] * c + v[1] * s;
  const dx = v[0] * c - u[0] * s,
    dz = v[1] * c - u[1] * s;
  const h = Math.hypot(dx, dz);
  const lateral = [0, -42, 44, -12][wing] / h;
  const position: Vec3 = [
    origin[0] + x + dz * lateral,
    origin[1] + slope * z + [0, 8, -7, 18][wing],
    origin[2] + z - dx * lateral,
  ];
  const accel = (omega * omega * (u[0] * v[1] - v[0] * u[1])) / h;
  const rotation = airframe(
    Math.atan2(dx, -dz),
    Math.atan2(dz * slope, h),
    Math.atan(accel / 9.81),
  );
  return { position, rotation };
}
