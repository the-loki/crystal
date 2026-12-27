import type { Path } from "./colony.ts";

export const flyways = [
  {
    flat: "headland",
    x: 5370,
    z: 10961,
    y: 171,
    rx: 682,
    rz: 533,
    phase: 0.923,
    rate: 0.0258,
    count: 11,
  },
  {
    flat: "rose",
    x: 7902,
    z: 10908,
    y: 144,
    rx: 714,
    rz: 556,
    phase: -1.77,
    rate: -0.0248,
    count: 9,
  },
] as const;
type Flyway = (typeof flyways)[number];
const { cos, sin } = Math;

export function migration(route: Flyway, i: number, t: number): Path {
  const { rx, rz, rate, phase } = route;
  const a = phase + rate * t;
  const dx = -rx * sin(a) * rate,
    dz = rz * cos(a) * rate;
  const yaw = Math.atan2(dx, dz);
  const wing = i % 2 ? 1 : -1;
  const order = Math.ceil(i / 2);
  const trail = order * (4.414 + 0.45 * wing) + 0.573 * cos(i * 31.1 + 0.57 * t);
  const side = order * (3.732 + 0.22 * wing) * wing + 0.631 * sin(i * 0.791 + 0.376 * t);
  const x = route.x + rx * cos(a) - trail * sin(yaw) + side * cos(yaw);
  const z = route.z + rz * sin(a) - trail * cos(yaw) - side * sin(yaw);
  const y = route.y + 9.4 * sin(3 * a) - order * 0.419 + 0.611 * sin(a + 4.6 * i + t * 0.602);
  const bank = 0.077 * sin(t * 0.88 + i * 0.17) + Math.sign(rate) * 0.044;
  return { position: [x, y, z], yaw, bank, air: 1, spread: 1, run: 0 };
}
