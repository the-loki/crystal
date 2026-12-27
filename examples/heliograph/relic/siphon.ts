import { lathe } from "@crystal/geometry";
import type { Collider } from "../flight/terrain.ts";
import type { Build } from "./lift.ts";
import {
  ash,
  axial,
  bone,
  cement,
  Frame,
  iron,
  jade,
  ochre,
  ore,
  rust,
  sea,
  sides,
  slate,
  world,
  type Yard,
  yaw,
} from "./yard.ts";

const cross = -884;
const supports = [-592, -471, -349, -230, 127];
const spans = [
  [-666, -172],
  [58, 274],
];
export function siphon(add: Build) {
  for (const v of supports) {
    const bottom = v > 0 ? 31 : v < -318 ? 116 : 17;
    add([cross, (408 + bottom) / 2, v], [55, 408 - bottom, 41], cement);
    add([cross, 377, v], [63, 21, 49], slate);
    add([cross, 414, v], [71, 34, 58], bone);
  }
  for (const [a, b] of spans) {
    add([cross, 437, (a + b) / 2], [73, 23, b - a], slate);
  }
  add([cross, 422, 298], [106, 128, 154], cement);
  add([cross, 480, 292], [129, 39, 147], slate);
  add([cross, 518, 321], [74, 48, 61], ash);
  add([cross, 604, 291], [28, 228, 34], ore);
  add([cross, 731, 292], [77, 44, 87], sea);
  add([cross, 753, 299], [94, 19, 112], ore);
  add([cross, 785, 319], [54, 49, 44], bone);
  add([cross, 476, -606], [112, 66, 83], cement);
  add([cross, 440, -235], [99, 95, 76], bone);
  add([cross, 523, -247], [49, 97, 53], slate);
}

export function siphonHulls(hulls: Collider[]) {
  const box = (x: number, y: number, v: number, w: number, h: number, d: number) =>
    hulls.push({ center: world(x, y, v), size: [w, h, d], yaw });
  for (const [a, b] of spans) box(cross, 464, (a + b) * 0.5, 68, 36, b - a);
  box(cross, 517, -606, 62, 19, 31);
  box(cross, 610, 291, 71, 228, 79);
  box(cross, 778, 228, 25, 26, 267);
  for (const s of sides) box(cross + s * 42, 604, 289, 14, 229, 98);
}
function pressureVessel(f: Frame) {
  f.drum([cross, 614, 291], 39.1, 161, ore, 38.7, 39);
  f.drum([cross, 514, 291], 21, 45, jade, 39, 39);
  f.drum([cross, 702, 291], 39, 18, rust, 26, 39);
  for (let i = 0; i < 4; i++) {
    const y = 543 + i * 47;
    f.drum([cross, y, 291], 42.14, 14.1, i % 3 === 0 ? ochre : sea, 42.71, 39);
    f.drum([cross, y + 9, 291], 40.21, 5.81, ash, 40.72, 39);
  }
  for (const s of sides) {
    const x = cross + 43 * s;
    for (const d of sides) {
      const v = 291 + d * 48;
      f.beam([x, 493, v], [x - s * 8, 742, v - d * 16], 11, 13.5, bone);
      f.beam([x + s * 5, 498, v], [x - s * 4, 740, v - d * 17], 4.1, 11.71, jade);
      f.block([x, 523, v], [16.1, 46.41, 19.22], ore);
    }
    for (let i = 0; i < 5; i++) {
      const y = 514 + i * 42;
      const a = 43 - i * 2;
      f.beam(
        [x - i * s, y, 291 + (i % 2 ? a : -a)],
        [x - (i + 1) * s, y + 42, 291 + (i % 2 ? -a : a)],
        4.9,
        6.32,
        ash,
      );
    }
  }
  f.block([cross, 771, 229], [26, 11, 278], rust);
  f.block([cross, 793, 229], [27, 7, 273], ochre);
  for (const s of sides) {
    const x = cross + s * 11;
    for (let i = 0; i < 19; i++) {
      const v = 97 + i * 14;
      f.beam([x, i % 2 ? 771 : 793, v], [x, i % 2 ? 793 : 771, v + 14], 5.31, 4.25, ore);
    }
    f.beam([x, 793, 104], [x, 818, 313], 1.51, 1.51, iron);
  }
  f.drum([cross, 815, 319], 14, 15, jade, 9, 12);
  f.block([cross, 783, 97], [31, 17, 18], sea);
}
function siphonPipe(f: Frame, a: number, b: number) {
  for (const side of sides) {
    const x = cross + side * 16.4;
    f.add(
      lathe(
        [
          [11.5, a],
          [14.7, a],
          [14.7, b],
          [11.5, b],
          [11.5, a],
        ],
        26,
        side > 0 ? jade : rust,
      ),
      [x, 463, 0],
      axial,
    );
    const n = Math.ceil((b - a) / 48);
    for (let i = 0; i <= n; i++) {
      const v = a + ((b - a) * i) / n;
      f.add(
        lathe(
          [
            [12, v - 2],
            [16.4, v - 2],
            [16.4, v + 2],
            [12, v + 2],
            [12, v - 2],
          ],
          20,
          ash,
        ),
        [x, 463, 0],
        axial,
      );
    }
    f.block([cross + 35.11 * side, 437, (a + b) / 2], [4.31, 11.12, b - a + 0.4], ochre);
  }
}
export function rupture(yard: Yard) {
  const f = new Frame();
  pressureVessel(f);
  for (const [a, b] of spans) siphonPipe(f, a, b);
  yard.add(f.finish());
}
