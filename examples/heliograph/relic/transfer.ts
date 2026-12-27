import type { Collider, HeightAt } from "../flight/terrain.ts";
import type { Build } from "./lift.ts";
import {
  amber,
  ash,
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

const incline = [
  [343, 415],
  [657, 350],
  [925, 350],
  [1456, 111],
] as const;
function line(i: number, t: number) {
  const [x, y] = incline[i],
    [u, h] = incline[i + 1];
  return [x + (u - x) * t, y + (h - y) * t] as const;
}
export function transfer(heightAt: HeightAt, add: Build) {
  for (const z of [-346, -516]) {
    add([788, 388, z], [23, 269, 27], slate);
    add([788, 505, z], [33, 30, 41], bone);
    add([788, 526, z], [28, 13, 35], sea);
    add([788, 351, z], [29, 24, 40], cement);
  }
  add([788, 503, -431], [18, 11, 178], ore);
  add([791, 350, -434], [268, 11, 28], cement);
  add([788, 510, -431], [15, 9, 176], sea);
  add([788, 503, -431], [31, 16, 33], sea);
  for (const s of sides) {
    add([788, 351, -434 + s * 52], [46, 12, 76], slate);
    add([439, 372, -434 + s * 20], [120, 72, 10], cement);
    add([788, 362, -434 + s * 15], [33, 10, 4], jade);
  }
  add([788, 370, -434], [49, 6, 37], sea);
  add([433, 411, -434], [132, 12, 52], slate);
  add([458, 394, -434], [18, 30, 31], iron);
  add([739, 361, -428], [46, 8, 7], jade);
  add([827, 361, -440], [46, 8, 7], rust);
  for (let i = 0; i < incline.length - 1; i++) {
    const spans = [5, 4, 9][i];
    for (let j = 0; j < spans; j++) {
      const [x, y] = line(i, j / spans);
      const [a, , b] = world(x, 0, -434);
      const floor = heightAt(a, b) - 24;
      if (floor < y) add([x, (floor + y) / 2, -434], [9, y - floor, 16], cement);
    }
  }
}
// The inclined sections drop by up to 45 cm per metre. Keep the staircase
// of fixed yaw-only collision boxes within 2.6 m of the rail deck.
export function inclineHulls(hulls: Collider[]) {
  for (const i of [0, 2]) {
    const n = Math.ceil((incline[i][1] - incline[i + 1][1]) / 5);
    const width = (incline[i + 1][0] - incline[i][0]) / n;
    for (let j = 0; j < n; j++) {
      const [x, y] = line(i, (j + 0.5) / n);
      hulls.push({ center: world(x, y, -434), size: [width, 12, 26], yaw });
    }
  }
}
export function embankment(f: Frame) {
  for (const i of [0, 2]) {
    const [x, y] = incline[i],
      [u, h] = incline[i + 1];
    f.beam([x, y, -434], [u, h, -434], 26, 10, cement);
  }
}
function rails(f: Frame) {
  for (let i = 0; i < incline.length - 1; i++) {
    const [x, y] = incline[i],
      [u, h] = incline[i + 1];
    for (const s of sides) {
      const z = -434 + s * 12;
      f.beam([x, y + 5, z], [u, h + 5, z], 2.3, 5.2, sea);
      f.beam([x, y - 2, z + s * 0.8], [u, h - 2, z + s * 0.8], 1.65, 2.5, ore);
      f.beam([x + 0.09, y + 6, z + s * 1.1], [u - 0.09, h + 6, z + s * 1.1], 0.43, 1.15, ochre);
      for (const q of [3.1, 8.2]) {
        const z = -434 + s * q;
        f.beam([x, y + 6, z], [u, h + 6, z], 1.18, 2, iron);
        f.beam([x + 0.1, y + 7, z], [u - 0.1, h + 7, z], 1.44, 0.56, ash);
      }
    }
    const sleepers = Math.ceil((u - x) / 6.1);
    for (let j = 0; j < sleepers; j++) {
      const [u, v] = line(i, j / sleepers);
      f.block([u, v + 5.75, -434], [0.91, 0.82, 20.72], slate);
    }
  }
}
function bridge(f: Frame) {
  for (const sign of sides) {
    const x = 788 + sign * 8.86;
    f.block([x, 505, -431], [2.6, 3.81, 178], jade);
    f.block([x, 507.1, -431], [3.1, 1.1, 178.6], ochre);
    f.block([x, 498, -431], [4.12, 1.32, 178], iron);
    for (let i = 0; i < 12; i++) {
      const z = -515 + 14 * i;
      f.beam(
        [x + sign * 1.11, i % 2 ? 504 : 498, z],
        [x + sign * 1.11, i % 2 ? 498 : 504, z + 14],
        1.53,
        1.07,
        rust,
      );
      f.block([x + sign * 1.48, 506, z + 6.57], [0.31, 1, 1.22], amber);
      f.block([788 + sign * 4.43, 497, z + 7], [1.34, 1.9, 12.6], ash);
    }
  }

  for (let i = 0; i < 25; i++) {
    const z = -506 + i * 6.25;
    f.block([788, 511, z], [15.52, 7.7, 0.63], bone);
  }
  f.block([788, 514.4, -431], [17, 1.2, 157], cement);

  f.block([788, 512, -431], [34, 2.1, 37], ochre);
  f.block([788, 499, -431], [31.1, 3, 35], rust);
  for (const d of sides) {
    f.block([788 + d * 16.06, 504, -431], [2.24, 4, 22], iron);
    f.block([788 + d * 17.18, 504, -431], [0.84, 1.14, 12], amber);
  }
}
function shaft(f: Frame, z: number) {
  for (const sign of sides) {
    f.block([788 + sign * 11, 408, z], [4, 171, 11], sea);
    f.block([788 + sign * 12, 406, z + 5.1], [4, 173, 4], ochre);
    f.block([788 + sign * 12, 406, z - 5.1], [4, 173, 4], jade);
    for (let i = 0; i < 10; i++)
      f.block([788 + sign * 13, 365 + i * 13.2, z], [2.6, 3.25, 10.22], iron);
  }
  f.block([788, 510, z], [34.62, 6.4, 42], sea);
  f.block([788, 515, z], [36, 2.1, 44], rust);
  f.block([788, 355, z], [32, 5, 41.46], jade);
  f.block([788, 532, z], [31, 3, 38], bone);
  f.block([788, 529, z], [33, 3, 37], ore);
}
function portal(f: Frame) {
  for (const s of sides) {
    const z = -434 + s * 20;
    f.block([500, 371, z], [7, 76, 9], bone);
    f.block([504, 395, z], [3, 22, 6], jade);
    f.block([506, 403, z], [2.1, 1.4, 3.9], amber);
    f.block([452, 403, z - s * 6], [81, 6, 4], rust);
    f.block([471, 396, z - s * 4.8], [6, 23, 2.8], ash);
  }
  f.block([500, 411, -434], [10, 7, 54], ochre);
  f.block([499, 416, -434], [16, 3.4, 57], bone);
  for (let j = 0; j < 15; j++)
    f.block([505, 410, -456 + j * 3.13], [1.3, 4.16, 1.22], iron, 0, [-0.51, 0, 0]);
  for (let i = 0; i < 16; i++) f.block([467, 390 + i * 1.01, -434], [0.65, 0.25, 30], ash);
}
function platforms(f: Frame) {
  for (const s of sides) {
    const x = 788 + s * 22.1;
    f.block([x, 355, -434], [3.72, 2.14, 181], jade);
    f.block([x, 351, -434], [6, 2.67, 182], ore);
    f.block([x, 371, -434], [7.32, 4.3, 39], rust);
    f.block([x, 369, -434], [7.62, 0.72, 37], ochre);
    f.block([788, 373.3, -434 + s * 12], [44, 1.24, 5.92], ash);
    f.block([788, 356.72, -434 + s * 58], [28.67, 1.53, 74], cement);
    for (const d of sides) {
      f.beam([x, 354, -434 + s * 20], [788 + d * 17, 366, -434 + s * 14], 2.05, 3.13, ore);
      f.beam([788 + s * 8, 497, -431 + d * 55], [788 + s * 9, 470, -431 + d * 83], 4.15, 4.2, ore);
      f.beam(
        [788 + s * 9.3, 498, -431 + d * 46],
        [788 + s * 9.3, 462, -431 + d * 82],
        2.12,
        2.16,
        jade,
      );
    }
    f.block([788, 361.6, -434 + s * 15.2], [36, 5.32, 4.8], iron);
    f.block([788, 361.84, -434 + s * 17.49], [34, 2.11, 0.88], sea);
  }
}
function tram(f: Frame, x: number, z: number) {
  f.block([x, 358, z], [48, 2.18, 7.27], iron);
  f.block([x, 362, z], [46.62, 3.55, 7.32], sea);
  f.block([x, 365.2, z], [46.9, 1.68, 7.2], bone);
  f.block([x - 17, 366.6, z], [7.21, 1.36, 5.7], ash);
  f.block([x + 21, 364, z], [5.84, 3.7, 6.7], ochre);
  for (let i = 0; i < 13; i++) f.block([x - 22 + i * 3.64, 362, z], [0.79, 3.84, 7.51], cement);
}
export function transit(yard: Yard) {
  const f = new Frame();
  rails(f);
  tram(f, 739, -428);
  tram(f, 827, -440);
  portal(f);
  platforms(f);
  bridge(f);
  shaft(f, -346);
  shaft(f, -516);
  yard.add(f.finish());
}
