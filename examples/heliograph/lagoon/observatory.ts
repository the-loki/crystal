import { lathe, surface } from "@crystal/geometry";
import type { Vec3 } from "@crystal/renderer";
import { bridge } from "./dock.ts";
import { instrumentBack, opticalBench } from "./machinery.ts";
import {
  type Animate,
  carbon,
  chalk,
  copper,
  cyan,
  glass,
  ivory,
  ochre,
  origin,
  Parts,
  type Place,
  path,
  pose,
  steel,
  tau,
  tide,
  vermilion,
} from "./parts.ts";

export const center: Vec3 = [-145, 0, -58];
export const yaw = 0.3;
export const bearing = 94;
const upright: Vec3 = [Math.PI / 2, 0, 0];

function stationHouse(hub: Parts) {
  hub.drum([0, 2, 0], 38, 9, carbon, "alloy", 46, 88);
  hub.drum([0, 3.6, 0], 43, 3.2, ivory, "enamel", 48, 88);
  hub.ring([0, 3.87, 0], 46.5, 0.66, vermilion, "enamel");
  hub.ring([0, 5.65, 0], 44.85, 0.25, copper);
  hub.drum([0, 6.41, 0], 45.55, 0.35, steel, "grate", 45.43, 88);
  hub.drum([0, 11, 0], 24.6, 16.2, steel, "alloy", 20, 72);
  hub.drum([0, 12.6, 0], 22.8, 9.5, tide, "enamel", 21, 72);
  hub.add(
    "enamel",
    lathe(
      [
        [18, 15],
        [21, 16],
        [31, 20],
        [33, 22],
        [33.1, 23.2],
        [32.1, 24],
        [28, 24.3],
      ],
      80,
    ),
    chalk,
  );
  hub.drum([0, 24.45, 0], 33, 1.1, carbon, "alloy", 33.5, 88);
  hub.drum([0, 28.19, 0], 30, 6.6, glass, "visor", 31.8, 88);
  hub.drum([0, 32.1, 0], 35, 1.8, ivory, "enamel", 36.3, 88);
  hub.drum([0, 33.2, 0], 34.25, 1.12, steel, "alloy", 31.5, 88);
  hub.drum([0, 34.05, 0], 29, 0.86, ivory, "enamel", 27, 88);
  hub.ring([0, 31.15, 0], 33.9, 0.29, vermilion, "enamel");
  hub.ring([0, 25.42, 0], 31.25, 0.26, cyan, "lamp");
  for (let i = 0; i < 42; i++) {
    const a = (i * tau) / 42;
    const pt = (r: number, y: number): Vec3 => [r * Math.sin(a), y, r * Math.cos(a)];
    hub.line([pt(30.1, 24), pt(32.4, 31.7)], i % 3 ? 0.21 : 0.35, i % 3 ? steel : ivory);
    if (i % 2 === 0) {
      hub.line([pt(24, 6), pt(29, 20.3)], 0.65, carbon);
      hub.line([pt(25, 6), pt(29.8, 20.3)], 0.28, ochre, "enamel");
    }
  }
  for (const s of [-1, 1]) {
    hub.drum([s * 39, 3, 0], 14, 10.6, steel, "alloy", 12, 48);
    hub.drum([s * 39, 8.5, 0], 12.5, 2.7, vermilion, "enamel", 13, 48);
    hub.ring([s * 39, 9.96, 0], 11.8, 0.26, cyan, "lamp");
  }
}

export function mast(side: number) {
  const height = side > 0 ? 134 : 159;
  function rib(y: number, x: number, z: number): Vec3 {
    const t = y / height;
    const spread = 40 + 17 * Math.sin((y - 68) * 0.0305) + 13 * Math.exp(-y * 0.094);
    return [side * spread + x * (10.4 - 7 * t), y, z * (11 - 6 * t) + 8 * Math.sin(4 * t) - 6];
  }
  return { height, rib };
}

function fin(hub: Parts, side: number) {
  const { height, rib } = mast(side);
  const sign = (v: number) => Math.sign(v) * Math.abs(v) ** 0.55;
  const point = (u: number, v: number) =>
    rib(6 + v * (height - 6), sign(Math.cos(u * tau)), sign(-Math.sin(u * tau)));
  hub.add("enamel", surface(20, 44, point), ivory);
  hub.block(rib(height, 0, 0), [6.96, 1.7, 10.1], vermilion, "enamel", origin, 0.72);
  for (const [x, z] of [
    [0.8, 0.83],
    [0.8, -0.83],
    [-0.8, 0.83],
    [-0.8, -0.83],
  ])
    hub.line(
      path(28, (t) => rib(8 + t * (height - 8), x, z)),
      0.6,
      copper,
    );
  for (const z of [-1, 1]) {
    hub.add(
      "alloy",
      surface(3, 35, (u, v) => rib(11 + v * (height - 12), z * (u - 0.5) * 0.94, z * 1.015)),
      carbon,
    );
    hub.line(
      path(34, (t) => rib(11 + t * (height - 12), 0.21 * side, z * 1.05)),
      0.55,
      vermilion,
      "enamel",
    );
    hub.line(
      path(34, (t) => rib(11 + t * (height - 12), -0.21 * side, z * 1.035)),
      0.18,
      cyan,
      "lamp",
    );
    for (let y = 14; y < height - 2; y += 6) {
      hub.line([rib(y, -0.52, z * 1.06), rib(y, 0.52, z * 1.06)], 0.24, steel);
    }
  }
  hub.line([rib(height, 0, 0), rib(height + 4, 0, 0)], 0.49, carbon);
  const [px, , pz] = rib(height, 0, 0);
  hub.drum([px, height + 5, pz], 0.78, 2, vermilion, "lamp", 0.72, 12);
  for (let i = 0; i < 4; i++) {
    const x = side * (84 + 10 * i);
    const z = i % 2 === 0 ? 31 : -24;
    hub.drum([x, 1, z], 3.7, 5, steel, "alloy", 3.3, 18);
    hub.drum([x, 3.84, z], 2.93, 1.85, ochre, "enamel", 2.3, 18);
    hub.line([rib(height - 7 - i * 6, side * 0.85, 0), [x, 4.5, z]], 0.21, steel);
  }
  const mount: Vec3 = [side * 54, bearing, 1.3];
  hub.add(
    "alloy",
    lathe(
      [
        [0, -10],
        [6.3, -10],
        [8, -8],
        [8, 7],
        [5, 10],
        [0, 10],
      ],
      40,
    ),
    carbon,
    mount,
    [0, 0, Math.PI / 2],
  );
  hub.line([[side * 39, bearing, 1.3], mount], 3.7, copper, "alloy", 22);
  hub.ring([side * 60, bearing, 1.3], 7, 0.69, vermilion, "enamel", [0, 0, Math.PI / 2]);
}

function instrument() {
  const wheel = new Parts();
  instrumentBack(wheel);
  wheel.ring(origin, 39.5, 2.65, carbon, "alloy", upright);
  wheel.ring([0, 0, 1.78], 40.1, 1.55, vermilion, "enamel", upright);
  wheel.ring([0, 0, -1.84], 40.15, 1.26, ivory, "enamel", upright);
  wheel.ring(origin, 35.42, 0.78, copper, "alloy", upright);
  wheel.ring(origin, 34.63, 0.23, cyan, "lamp", upright);
  for (let i = 0; i < 48; i++) {
    const a = (i * tau) / 48;
    const pt = (r: number, z = 0): Vec3 => [Math.cos(a) * r, Math.sin(a) * r, z];
    wheel.block(pt(37), [3.35, i % 4 ? 0.48 : 1.18, 1.5], steel, "alloy", [0, 0, a]);
    if (i % 4 === 0) {
      wheel.block(pt(40.24), [4.9, 4.2, 7.4], ivory, "enamel", [0, 0, a], 0.53);

      wheel.line([pt(35), pt(8)], 0.17, steel);
    }
  }
  wheel.add(
    "alloy",
    lathe(
      [
        [0, -4],
        [6.8, -4],
        [8.34, -1],
        [8.36, 3],
        [7.96, 5],
        [5.54, 6],
        [0, 6],
      ],
      56,
    ),
    copper,
    origin,
    upright,
  );
  wheel.ring([0, 0, 5.98], 5.4, 0.62, cyan, "lamp", upright);
  wheel.add(
    "visor",
    lathe(
      [
        [5.1, 6],
        [4.1, 6.73],
        [2.2, 7],
        [0, 7.13],
      ],
      32,
    ),
    glass,
    origin,
    upright,
  );
  return wheel;
}

export function observatory(place: Place): Animate {
  const hub = new Parts();
  stationHouse(hub);
  opticalBench(hub);
  for (const s of [-1, 1]) fin(hub, s);
  place("tower", hub, [pose(center, yaw)]);
  bridge(place, "pier", center[0], center[2], 44, 47);
  const rotor = pose(
    [center[0] + 1.3 * Math.sin(yaw), bearing, center[2] + 1.3 * Math.cos(yaw)],
    yaw,
  );
  place("pendulum", instrument(), [rotor], true);
  return (time, active) => {
    const tilt = 0.14 + 0.34 * Math.sin(0.19 * time) + 0.45 * active;
    const [sin, cos] = [Math.sin(tilt), Math.cos(tilt)];
    rotor[4] = Math.sin(yaw) * sin;
    rotor[5] = cos;
    rotor[6] = Math.cos(yaw) * sin;
    rotor[8] = Math.sin(yaw) * cos;
    rotor[9] = -sin;
    rotor[10] = Math.cos(yaw) * cos;
  };
}
