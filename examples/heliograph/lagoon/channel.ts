import { lathe } from "@crystal/geometry";
import type { Vec3 } from "@crystal/renderer";
import {
  carbon,
  chalk,
  copper,
  cyan,
  ivory,
  ochre,
  Parts,
  type Place,
  path,
  pose,
  steel,
  tau,
  tide,
  vermilion,
} from "./parts.ts";

function beacon() {
  const kit = new Parts();
  kit.add(
    "enamel",
    lathe(
      [
        [2.33, -1.7],
        [3.21, 0.26],
        [3.13, 0.93],
        [2.63, 1.68],
        [1.57, 1.84],
        [1.53, 2.04],
        [0, 2.14],
      ],
      18,
    ),
    vermilion,
  );
  kit.drum([0, 0.65, 0], 3.25, 0.47, carbon, "alloy", 3.28, 18);
  kit.drum([0, 1.35, 0], 3.02, 0.37, chalk, "enamel", 2.83, 18);
  kit.drum([0, 2.47, 0], 1.53, 0.86, steel, "alloy", 1.16, 14);
  kit.drum([0, 5.5, 0], 0.29, 6.2, tide, "enamel", 0.2, 12);
  for (let i = 0; i < 3; i++) {
    const a = (i * tau) / 3;
    kit.line(
      [
        [1.53 * Math.cos(a), 1.9, 1.53 * Math.sin(a)],
        [0.45 * Math.cos(a), 6.25, 0.45 * Math.sin(a)],
      ],
      0.149,
      ochre,
      "enamel",
    );
  }
  kit.drum([0, 6.6, 0], 1.21, 0.53, steel, "alloy", 1.27, 14);
  kit.drum([0, 7.53, 0], 0.87, 1.35, cyan, "lamp", 0.82, 14);
  kit.drum([0, 8.3, 0], 1.04, 0.34, ivory, "enamel", 0.64, 14);
  kit.line(
    [
      [0, 8.34, 0],
      [0, 10.6, 0],
    ],
    0.088,
    copper,
  );
  kit.block([-1.41, 9.75, 0], [2.83, 1.04, 0.16], vermilion, "enamel", [0, -0.27, 0.12]);
  return kit;
}

function navigation(place: Place) {
  const boats: Float32Array[] = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 11; i++) {
      const z = 92 + i * 71;
      const x = side * (48 + 0.53 * i * i) + Math.sin(0.48 * i) * 12.5;
      boats.push(pose([x, 0, z]));
    }
    for (let i = 0; i < 9; i++) {
      const a = i * 0.22;
      const x = side < 0 ? -306 + Math.sin(a) * -71 : 445 + Math.sin(a) * 301;
      const z = side < 0 ? Math.cos(a) * 264 - 113 : Math.cos(a) * 132 + 255;
      boats.push(pose([x, 0, z]));
    }
  }
  place("buoy", beacon(), boats, true);
  return (time: number) => {
    for (const [i, m] of boats.entries()) {
      const a = time * 1.83 + i * 2.21;
      const roll = 0.071 * Math.sin(a + 0.71) + 0.024 * Math.sin(time * 3.6 + i);
      m[0] = m[5] = Math.cos(roll);
      m[1] = Math.sin(roll);
      m[4] = -m[1];
      m[13] = 0.21 * Math.sin(a) + 0.07 * Math.sin(time * 3.1 + i * 0.81);
    }
  };
}

export const link: Vec3[] = [
  [55, 19, -24],
  [99, 22, -49],
  [144, 25, -75],
  [191, 25, -103],
  [225, 32, -184],
  [314, 29, -186],
  [391, 25, -206],
  [471, 19, -225],
  [483, 17, -295],
  [492, 18, -377],
  [514, 16, -461],
  [540, 17, -520],
];

function power(place: Place) {
  const rig = new Parts();
  for (const [i, [x, y, z]] of link.entries()) {
    const fixed = i === 3 || i === 4 || i === 5;
    if (!fixed) {
      rig.drum([x, 1, z], 2.88, 4.3, tide, "enamel", 2.4, 14);
      rig.drum([x, 3, z], 2.36, 0.57, ochre, "enamel", 2.55, 14);
    }
    const h = fixed ? 5 : 3;
    rig.drum([x, h + 0.5 * (y - h), z], 0.88, y - h, ivory, "enamel", 0.52, 10);
    rig.drum([x, y - 2, z], 0.85, 2, vermilion, "enamel", 0.86, 10);
    rig.block([x, y - 1, z], [1.47, 1, 7.36], steel, "alloy");
    rig.block([x, y + 0.38, z], [1.29, 0.63, 1.68], cyan, "lamp");
    for (const side of [-1, 1]) {
      const dz = side * 3.28;
      rig.drum([x, y, z + dz], 0.41, 1.55, copper, "alloy", 0.36, 8);
      if (i === 0) continue;
      const [px, py, pz] = link[i - 1];
      const drop = Math.hypot(x - px, z - pz) * 0.095;
      rig.line(
        path(13, (t) => [
          px + (x - px) * t,
          py + (y - py) * t - 4 * t * (1 - t) * drop,
          pz + (z - pz) * t + dz,
        ]),
        0.126,
        carbon,
      );
    }
  }
  place("power", rig, [pose()]);
}

export function channel(place: Place) {
  power(place);
  return navigation(place);
}
