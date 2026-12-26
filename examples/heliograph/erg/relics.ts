import { type Color, surface, type Vec3 } from "@crystal/geometry";
import type { Collider } from "../flight/terrain.ts";
import { axial, Frame, tau } from "../solar/frame.ts";
import { bronze, carbon, ember, ice, mount, sides, teal, world, type Yard } from "./yard.ts";

export const gates = [
  [-407, -183, 0.31, 1],
  [348, -245, -0.61, 0.847],
] as const;
const teeth = [
  [-234, 459, 0.58, 1.21],
  [-267, 442, 0.47, 0.816],
  [-284, 478, 0.66, 0.727],
  [-173, 501, -0.145, 0.87],
  [283, 459, -0.39, 1.12],
  [328, 433, -0.43, 1],
  [355, 421, -0.57, 0.721],
] as const;
const umber: Color = [0.414, 0.189, 0.089];
const sandstone: Color = [0.816, 0.452, 0.223];
const burnt: Color = [0.364, 0.104, 0.036];
function crag(
  x: number,
  z: number,
  top: number,
  r: number,
  lean: number,
  fine: boolean,
  tint: Color,
) {
  const point = (u: number, v: number): Vec3 => {
    const a = u * tau;
    const y = -159 + (159 + top) * v;
    const split =
      0.066 * Math.sin(5 * a + x) + 0.041 * Math.cos(7 * a + z) + 0.06 * Math.cos(3 * a - 9 * v);
    const ridge = 0.082 * Math.cos(23 * v + 3 * a + x) + 0.039 * Math.sin(106 * v + 2 * a);
    const taper = 1.29 - 0.47 * v + 0.26 * Math.sin(Math.PI * v * 2);
    const cap = 1 - Math.max(0, (v - 0.872) / 0.128) ** 3;
    const width = r * cap * (taper + split + ridge);
    const bow = lean * Math.sin(v * Math.PI) * 0.42 + lean * (v - 0.69);
    const chips = (4.21 * Math.sin(a + 0.1 * x) + 1.913 * Math.cos(4 * a)) * (1 - cap ** 9) * cap;
    return [
      x + bow + width * Math.sin(a),
      y + chips,
      z + width * Math.cos(a) * 0.92 + 5.17 * Math.sin(4.88 * v + lean),
    ];
  };
  return surface(fine ? 28 : 12, fine ? 39 : 14, point, tint);
}
function lintel() {
  const d = new Frame();
  for (const s of sides) {
    d.hull(
      [
        [24, s * 52, 0, 12, 15],
        [53, s * 48, 0, 18, 17],
        [82, s * 42, 0, 21, 16],
      ],
      umber,
    );
    d.hull(
      [
        [50, s * 44, 0, 11, 16],
        [65, s * 34, 0, 16, 18],
        [93, s * 31, 0, 19, 16],
      ],
      sandstone,
    );
    d.hull(
      [
        [28, s * 58, 0, 26, 18],
        [36, s * 57, 0, 23, 17],
        [43, s * 56, 0, 24, 18],
      ],
      burnt,
    );
    d.hull(
      [
        [72, s * 55, 0, 16, 16],
        [93, s * 54, 0, 16, 13],
        [100 + s * 4, s * 57, 0, 11, 9],
      ],
      umber,
    );
  }
  d.hull(
    [
      [65, 0, 0, 16, 13],
      [73, 0, 0, 24, 18],
      [91, 0, 0, 26, 17],
      [99, -3, 0, 17, 13],
    ],
    sandstone,
  );
  d.hull(
    [
      [59, 0, 0, 9, 13],
      [73, 0, 0, 13, 20],
      [99, 0, 0, 14, 16],
      [112, 0, 0, 4, 7],
    ],
    burnt,
  );
  return d.finish();
}
function ruins(fine: boolean) {
  const d = new Frame();
  for (const s of sides) {
    d.add(crag(s * 61, 0, 108 + s * 9, 24, -s * 12, fine, umber));
    d.add(crag(s * 84, 5, 77 - s * 18, 18, s * 9, fine, sandstone));
    d.add(crag(s * 91, 28, 32 + s * 11, 13, -s * 13, fine, burnt));
    d.add(crag(s * 46, -15, 56 + s * 11, 13, s * 3, fine, sandstone));
    d.add(crag(s * 69, -23, 63 + s * 12, 12, -s * 5, fine, umber));
  }
  return d.finish();
}
function key() {
  const d = new Frame();
  for (const s of sides) {
    d.block([s * 41, 23, -21], [5.314, 55, 7.223], teal);
    d.block([s * 41.4, 19.08, -24.4], [2.282, 45.19, 1.578], bronze);
    for (let j = 0; j < 6; j++) {
      const y = 4.16 + j * 5.86;
      d.block([s * 41.43, y, -25.143], [3.287, 0.862, 1.126], j < 3 ? ice : bronze);
    }
    d.drum([s * 35, 49, -20], 3.872, 8.827, carbon, 3.023, 9);
    d.drum([s * 35, 28, -20], 0.389, 35, bronze, 0.459, 6);
    d.drum([s * 35, 11, -20], 2.117, 10, bronze, 1.542, 10);
    d.drum([s * 35, 6.18, -20], 2.386, 1.536, ember, 2.13, 10);
  }
  const eye = new Frame();
  for (const s of sides) {
    d.beam([s * 9, 83, -19], [s * 44, 80, -17], 2.81, 3.728, teal);
    d.beam([s * 9, 83, -21], [s * 43, 80, -19], 0.88, 1.13, bronze);
    d.beam([s * 16, 67, -18], [s * 41, 56, -16], 3.57, 1.686, bronze);
    for (let i = 0; i < 4; i++) {
      const x = 21.584 + i * 6.43;
      const h = 18 - i * 3.31;
      d.block([s * x, 89.69, -17.661], [3.017, h, 3.329], teal, 0, [0, 0, -s * 0.17]);
      d.block([s * x, 88.71, -19.312], [1.253, h * 0.66, 1.67], bronze, 0, [0, 0, -s * 0.17]);
      d.block([s * x, 87.59, -20.29], [0.742, h * 0.309, 0.53], ember, 0, [0, 0, -s * 0.17]);
    }
  }
  eye.drum([0, 0, 0], 15.724, 6.21, carbon, 15.442, 24, axial);
  eye.drum([0, 0, -3.364], 12.317, 1.726, teal, 12.43, 24, axial);
  eye.hoop(11.5, 1.94, -4.13, 2.016, bronze, 32);
  eye.hoop(7.15, 0.91, -4.324, 1.17, ice, 32);
  eye.drum([0, 0, -5.318], 2.687, 5.411, carbon, 4.16, 24, axial);
  eye.hoop(3.42, 0.81, -7.527, 1.773, bronze, 24);
  eye.drum([0, 0, -8.368], 2.71, 1.836, teal, 2.136, 16, axial);
  eye.drum([0, 0, -9.291], 1.657, 0.482, ember, 1.331, 16, axial);
  for (let j = 0; j < 24; j++) {
    const a = (tau * j) / 24;
    const radial = [-Math.sin(a), Math.cos(a)];
    eye.block(
      [radial[0] * 9.612, radial[1] * 9.612, -4.486],
      [0.813, 2.736, 0.874],
      j % 3 ? bronze : ember,
      0,
      [0, 0, a],
    );
  }
  for (let j = 0; j < 12; j++) {
    const a = (tau * j) / 12;
    eye.block(
      [14.117 * Math.sin(a), 14.117 * Math.cos(a), -3.147],
      [1.68, 6.244, 2.312],
      j % 3 ? bronze : ice,
      0,
      [0, 0, -a],
    );
  }
  d.add(eye.finish(), [0, 82, -19.114]);
  return d.finish();
}

export function relics(site: Yard) {
  const mounts = gates.map(([x, z, yaw, scale]) => mount(x, 0, z, yaw, scale));
  site.add(lintel(), mounts, { variant: 1957, range: 10520 });
  site.add(ruins(true), mounts, { variant: 1957, range: 2210 });
  site.add(ruins(false), mounts, { variant: 1957, beyond: 2210, range: 10520 });
  site.add(key(), mounts, { range: 4320 });
  const rear = teeth.map(([x, z, yaw, scale]) => mount(x, 0, z, yaw, scale));
  site.add(crag(0, 0, 73, 15, 18, true, sandstone), rear, { variant: 1957, range: 2760 });
  site.add(crag(0, 0, 73, 15, 18, false, sandstone), rear, {
    variant: 1957,
    beyond: 2760,
    range: 7750,
  });
}

export function relicBoxes(boxes: Collider[]) {
  for (const [x, z, yaw, k] of gates) {
    const sin = Math.sin(yaw),
      cos = Math.cos(yaw);
    function stone(u: number, y: number, v: number, w: number, h: number, d: number) {
      boxes.push({
        center: world(x + (u * cos + v * sin) * k, y * k, z + (v * cos - u * sin) * k),
        size: [w * k, h * k, d * k],
        yaw,
      });
    }
    stone(0, 79, 0, 62, 31, 30);
    stone(0, 87, -19, 21, 27, 13);
    for (const s of sides) {
      stone(s * 58, -16, 0, 38, 183, 36);
      stone(s * 77, -12, 4, 30, 158 - s * 24, 29);
      stone(s * 51, 75, 0, 32, 52, 26);
      stone(s * 49, 16, -16, 19, 83, 15);
    }
  }
  for (const [x, z, yaw, k] of teeth)
    boxes.push({ center: world(x, -16 * k, z), size: [27 * k, 152 * k, 23 * k], yaw });
}
