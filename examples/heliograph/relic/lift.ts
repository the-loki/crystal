import type { Color, Vec3 } from "@crystal/geometry";
import type { Collider, HeightAt } from "../flight/terrain.ts";
import { freightHulls } from "./cargo.ts";
import { carrierHulls } from "./carrier.ts";
import { hangingHulls } from "./collapse.ts";
import { crown, shoulderHulls } from "./crown.ts";
import { signs } from "./ledger.ts";
import { marketHulls } from "./market.ts";
import { portico, stairHulls, stairways } from "./promenade.ts";
import { plantHulls, switchyard } from "./pump.ts";
import { unloaderHulls, wharf } from "./quay.ts";
import { quayHulls } from "./quays.ts";
import { coolerHulls } from "./quench.ts";
import { riggingHulls } from "./rigging.ts";
import { siphon, siphonHulls } from "./siphon.ts";
import { race } from "./sluice.ts";
import { embankment, inclineHulls, transfer } from "./transfer.ts";
import { cisternHulls, settlement } from "./ward.ts";
import { winchHulls } from "./winch.ts";
import {
  ash,
  bone,
  cement,
  chalk,
  districtMeshes,
  Frame,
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

interface Pier {
  at: Vec3;
  size: Vec3;
  color: Color;
}
export type Build = (at: Vec3, size: Vec3, color: Color) => void;

function hoist(add: Build) {
  // Two counterweights flank the front and rear hoisting frames.
  for (const u of [-54, 164]) {
    add([u, 356, -236], [101, 576, 133], cement);
    add([u, 658, -229], [119, 48, 153], bone);
    add([u, 748, -236], [74, 136, 101], cement);
    add([u, 821, -248], [83, 18, 117], chalk);
    add([u, 285, 243], [109, 556, 133], cement);
    add([u, 599, 248], [124, 73, 152], bone);
    add([u, 658, 255], [94, 49, 115], slate);
    add([u, 574, 0], [81, 47, 350], ore);
  }
  add([54, 651, -278], [337, 42, 90], ore);
  add([56, 612, 2], [312, 31, 387], slate);
  add([45, 633, 7], [272, 13, 405], jade);
  add([66, 697, -257], [121, 48, 71], slate);
  add([67, 575, 272], [133, 66, 73], cement);
  add([218, 660, -230], [22, 94, 73], ore);
  add([221, 573, 250], [32, 146, 69], ore);
}
function intake(add: Build) {
  for (const side of sides) {
    const v = 73 + side * 107;
    add([61, 69, v], [406, 179, 78], cement);
    add([61, 168, v], [367, 23, 87], chalk);
    for (const u of [-127, 39, 247]) {
      add([u, 97, v - side * 30], [40, 208, 33], slate);
      add([u, 214, v - side * 35], [50, 28, 44], cement);
    }
  }
  add([60, 164, 73], [309, 43, 159], ore);
  add([61, 189, 76], [302, 8, 156], ash);
}

function works(heightAt: HeightAt) {
  const pieces: Pier[] = [];
  const add: Build = (at, size, color) => pieces.push({ at, size, color });
  hoist(add);
  crown(add);
  intake(add);
  race(add);
  signs(add);
  settlement(heightAt, add);
  transfer(heightAt, add);
  portico(heightAt, add);
  switchyard(add);
  wharf(add);
  siphon(add);
  return pieces;
}

export function relicColliders(heightAt: HeightAt): readonly Collider[] {
  const hulls = works(heightAt).map(({ at, size }) => ({ center: world(...at), size, yaw }));
  winchHulls(hulls);
  shoulderHulls(hulls);
  inclineHulls(hulls);
  stairHulls(hulls);
  marketHulls(hulls);
  quayHulls(hulls);
  coolerHulls(hulls);
  plantHulls(hulls);
  carrierHulls(hulls);
  freightHulls(hulls);
  riggingHulls(hulls);
  unloaderHulls(hulls);
  siphonHulls(hulls);
  hangingHulls(hulls);
  cisternHulls(heightAt, hulls);
  return hulls;
}
// Set the structural shells inside their nominal envelope, leaving room for
// the cast trim and cladding. Collision still uses the full exterior dimensions.
function core(size: Vec3, color: Color): Vec3 {
  const inset =
    color === cement ? 0.36 : color === ash || color === bone || color === chalk ? 0.14 : 0.27;
  return [size[0] - inset, size[1] - inset, size[2] - inset];
}

export function skyline(yard: Yard) {
  const shells = districtMeshes();
  for (const { at, size, color } of works(yard.heightAt)) {
    const [x, y, z] = at,
      [w, h, d] = core(size, color);
    const f = shells.at(x, z);
    if (h > 51)
      f.hull(
        [
          [y - h / 2, x, z, w / 2, d / 2],
          [y + h / 2, x, z, w / 2, d / 2],
        ],
        color,
        0.163,
      );
    else f.block(at, [w, h, d], color);
  }
  embankment(shells.at(810, -434));
  stairways(shells.at(643, -175));
  shells.upload(yard);
}

export function braces(yard: Yard) {
  const f = new Frame();
  for (const [u, face] of [
    [-54, -1],
    [164, 1],
  ]) {
    for (const [v, side] of [
      [-236, -1],
      [243, 1],
    ]) {
      const deck = side < 0 ? 637 : 554;
      f.block([u + face * 52, 408, v], [12, 271, 87], bone);
      for (const d of sides) {
        f.block([u + face * 56, 414, v + d * 43], [18, 282, 13], chalk);
        f.block([u + face * 63, 453, v + d * 32], [6, 174, 9], sea);
      }
      f.block([u + face * 61, deck - 143, v], [7, 86, 52], ochre);
      f.block([u + face * 63, 324, v], [13, 79, 31], rust);
      f.block([u + face * 56, 229, v], [26, 97, 61], slate);
    }
    f.block([u + 43 * face, 588, -2], [5, 8, 354], ochre);
    for (let i = 0; i < 10; i++) {
      const z = -170 + i * 34;
      f.beam(
        [u + 41 * face, i % 2 ? 592 : 554, z],
        [u + 41 * face, i % 2 ? 554 : 592, z + 34],
        6,
        6,
        rust,
      );
    }
  }
  yard.add(f.finish());
}
