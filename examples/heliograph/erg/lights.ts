import type { Vec3 } from "@crystal/renderer";
import { ramp } from "../solar/frame.ts";
import { gates } from "./relics.ts";
import { sides, world } from "./yard.ts";

const blue: Vec3 = [0.092, 0.643, 0.927],
  copper: Vec3 = [1, 0.488, 0.155];
function spot(position: Vec3, direction: Vec3, color: Vec3, radius: number, power: number) {
  return {
    lamp: {
      position,
      direction,
      color,
      radius,
      intensity: 0,
      type: "spot" as const,
      innerAngle: 0.39,
      outerAngle: 0.974,
    },
    power,
  };
}
export function lights() {
  const all = [
    spot(world(0, 109, 216), [0, -1, 0.8], copper, 197, 8937),
    spot(world(0, 326, 217), [0, -1, 0.76], blue, 136, 9134),
  ];
  for (const s of sides) {
    for (const z of [61.513, 120.796])
      all.push(spot(world(s * 13.87, 6.2, z - 1.5), [-s * 0.94, -0.76, -0.48], blue, 39, 397));
    all.push(
      spot(world(29.9 * s, -1.619, -14.09), [-s * 0.98, 0.19, 0.463], blue, 68, 532),
      spot(world(s * 111.38, 21.1, 123), [-0.12 * s, -1, 0.655], copper, 59, 1787),
      spot(world(s * 81, 29.71, 208), [0.47 * s, 0.75, -0.016], blue, 123, 4894),
      spot(world(s * 55, 14.81, 185), [-0.67 * s, -1, 0.095], copper, 51, 1067),
    );
  }
  for (const [x, z, yaw, k] of gates) {
    const c = Math.cos(yaw),
      a = Math.sin(yaw);
    for (const s of sides) {
      const at = world(x + k * (s * 35 * c - 23 * a), k * 12, z - k * (s * 35 * a + 23 * c));
      all.push(
        spot(
          at,
          [-0.321 * s * c + 0.245 * a, 1, 0.321 * s * a + 0.245 * c],
          copper,
          k * 97,
          3264 * k * k,
        ),
      );
    }
  }
  const visible: (typeof all)[number]["lamp"][] = [];
  function update(distance: number, active: number, eclipse: number) {
    visible.length = 0;
    const visibility =
      (1 - ramp(distance, 803, 1312)) *
      (0.392 + 0.608 * ramp(eclipse, 0.26, 0.986)) *
      (1 + active * 0.21);
    if (visibility <= 0) return;
    for (const { lamp, power } of all) {
      lamp.intensity = power * visibility;
      visible.push(lamp);
    }
  }
  return {
    update,
    values: () => visible,
    destroy: () => {
      all.length = visible.length = 0;
    },
  };
}
