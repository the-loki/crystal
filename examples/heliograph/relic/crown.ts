import type { Collider } from "../flight/terrain.ts";
import type { Build } from "./lift.ts";
import {
  amber,
  ash,
  bone,
  cement,
  chalk,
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

export function crown(add: Build) {
  add([51, 781, -259], [167, 53, 84], bone);
  add([51, 739, -259], [79, 37, 63], iron);
  add([51, 815, -259], [184, 16, 89], jade);
  add([24, 863, -278], [51, 87, 42], ash);
  add([24, 909, -278], [61, 12, 51], ochre);
  add([79, 841, -249], [30, 47, 45], cement);
  add([236, 569, -104], [55, 44, 63], jade);
  add([-115, 585, 138], [56, 23, 87], chalk);
  add([55, 594, 231], [127, 27, 142], sea);
  add([58, 706, 255], [313, 20, 97], ore);
  add([63, 684, 254], [174, 44, 57], cement);
}

export function shoulderHulls(hulls: Collider[]) {
  const block = (u: number, y: number, v: number, w: number, h: number, d: number) => {
    hulls.push({ center: world(u, y, v), size: [w, h, d], yaw });
  };
  for (const [u, face] of [
    [164, 1],
    [-54, -1],
  ]) {
    for (const side of sides) {
      for (let i = 0; i < 3; i++) block(u, 491 + 32 * i, side * (177 - 39 * i), 74, 50, 56);
      block(u + face * 61, 417, side * 238, 19, 301, 96);
    }
  }
  block(24, 947, -278, 6, 68, 6);
  block(50, 679, -13, 49, 68, 414);
}

function braces(f: Frame) {
  for (const [u, face] of [
    [164, 1],
    [-54, -1],
  ]) {
    for (const side of sides) {
      f.beam([u, 464, 188 * side], [u, 563, 68 * side], 65, 16, cement);
      for (const a of sides) {
        const x = u + 31.6 * a;
        f.beam([x, 465, 188 * side], [x, 565, 68 * side], 7, 23, ore);
        f.beam([x, 507, 176 * side], [x, 557, 123 * side], 7, 9, ochre);
        f.beam([x, 477, 179 * side], [x, 550, 171 * side], 5, 9, ash);
        f.beam([x, 491, 162 * side], [x, 551, 148 * side], 5, 7, ash);
      }
      f.block([u, 473, 174 * side], [87, 25, 31], ore);
      f.block([u, 472, 164 * side], [89, 12, 15], jade);
      for (const a of sides) {
        f.block([u + a * 34, 375, 158 * side], [9, 175, 9], iron);
        f.block([u + a * 34, 375, 153.7 * side], [4, 177, 2.6], rust);
      }
      for (let i = 0; i < 7; i++) {
        f.block([u, 303 + i * 24, 166 * side], [87, 4.4, 31], slate);
        f.block([u, 302 + i * 24, 153 * side], [63, 2, 4], ash);
      }
    }
    f.block([u, 552, -1], [99, 6, 337], iron);
    f.block([u, 547, -1], [95, 4, 326], ash);
    for (let z = -150; z <= 151; z += 20) {
      f.block([u, 544, z], [97, 6, 3.2], iron);
      f.block([u + face * 49, 545, z], [2.3, 2.1, 2.43], amber);
    }
  }
}

function lookout(f: Frame) {
  for (const [x, y, z, w, d] of [
    [51, 781, -259, 173, 86],
    [239, 573, -104, 56, 68],
    [-115, 587, 138, 58, 90],
  ]) {
    f.block([x, y, z], [w, 16, d], sea);
    for (const a of sides) {
      f.block([x, y + a * 8, z], [w + 5.4, 2, d + 6], ochre);
      f.block([x, y + a * 10.5, z], [w + 3, 3.3, d + 4], iron);
      for (let i = 0; i < w - 4; i += 9)
        f.block([x - w / 2 + i + 4, y, z + (a * d) / 2], [1.4, 16.4, 3.1], ash);
      for (let i = 0; i < d - 4; i += 7)
        f.block([x + (a * w) / 2, y, z - d / 2 + i + 4], [3.1, 16.4, 1.3], ash);
    }
  }
  f.beam([238, 548, -129], [183, 514, -160], 7, 8, iron);
  f.beam([238, 548, -89], [180, 543, -87], 7, 8, iron);
  for (let i = 0; i < 7; i++) {
    const z = -294 + i * 5;
    f.block([51, 898 - i * 5, z], [3.1, 21, 3.1], ore);
  }
  f.drum([24, 942, -278], 3.3, 66, ash, 1.1, 8);
  f.drum([24, 978, -278], 1.71, 6.3, amber, 1.7, 8);
  f.block([24, 950, -278], [34, 2.6, 4.3], ochre);
  for (const side of sides) {
    f.beam([24, 962, -278], [24 + 28 * side, 913, -278], 1.14, 2, rust);
  }
}

function transfer(f: Frame) {
  for (const u of [31, 69]) {
    f.block([u, 714, -6], [13, 9, 432], rust);
    f.block([u, 663, -4], [13, 12, 428], ore);
    for (let i = 0; i < 11; i++) {
      const z = i * 38 - 212;
      f.beam([u, i % 2 ? 663 : 714, z], [u, i % 2 ? 714 : 663, z + 38], 8, 8, ochre);
      f.block([u, 684, z], [6, 74, 6], iron);
    }
    for (let i = 0; i <= 4; i++) f.block([u, 650, -186 + i * 93], [14, 20, 18], slate);
  }
  f.block([50, 665, -7], [47.3, 9, 435], ash);
  for (const side of sides) {
    f.pipe(
      [
        [20, 695, 241 * side],
        [20, 693, 203 * side],
        [20, 681, 171 * side],
        [20, 681, 0],
      ],
      8,
      jade,
      12,
    );
    f.block([57, 705, 255 + side * 46], [322, 27.6, 9], iron);
    for (let i = 0; i < 11; i++) f.block([-94 + 30 * i, 705, 255 + side * 51], [6, 24, 5], ochre);
  }
  for (let i = 0; i < 10; i++) {
    const z = -185 + 39 * i;
    f.block([50, 713, z], [51, 5, 7], rust);
    f.block([50, 664, z], [51, 5, 7], ore);
  }
}
export function headworks(yard: Yard) {
  const f = new Frame();
  braces(f);
  lookout(f);
  transfer(f);
  yard.add(f.finish(), undefined, 2102);
}
