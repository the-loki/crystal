import type { Vec3 } from "@crystal/geometry";
import type { Collider, HeightAt } from "../flight/terrain.ts";
import { allowsRock } from "../terrain/rocks.ts";
import { bow, deck, stern } from "./dock.ts";
import { pods } from "./engines.ts";
import { gateDeck } from "./gate.ts";
import { axialLength, envelope } from "./lift.ts";
import { padLevel, quayLevel } from "./port.ts";
import { carrier, gate, harbor, mast, sides, yaw } from "./routes.ts";
import { roadside } from "./wayside.ts";

function local(rows: Collider[], origin: Vec3, turn = 0) {
  const c = Math.cos(turn),
    s = Math.sin(turn);
  return (x: number, y: number, z: number, w: number, h: number, d: number) => {
    rows.push({
      center: [origin[0] + x * c + z * s, origin[1] + y, origin[2] + z * c - x * s],
      size: [w, h, d],
      yaw: turn,
    });
  };
}
type Place = ReturnType<typeof local>;
function carrierHulls(add: Place) {
  // Cross the wider equatorial band with the narrower crown of each section.
  const cuts = [-283, -270, -247, -215, -172, -111, -39, 46, 118, 174, 215, 246, 267, 281, 287];
  for (let i = 1; i < cuts.length; i++) {
    const a = cuts[i - 1],
      b = cuts[i],
      x = (a + b) * 0.5;
    const u = Math.acos(-Math.min(axialLength, Math.max(-axialLength, x)) / axialLength) / Math.PI;
    const [, y, w] = envelope(u, 0.25);
    const r = Math.max(7, w + 2);
    const h = Math.max(7, envelope(u, 0.5)[1] - y + 3);
    add(x, y, 0, b - a, h * 1.31, r * 2);
    if (i !== cuts.length - 1) add(x, y, 0, b - a, h * 2, r * 1.29);
  }
  for (const [x, y, z] of pods) {
    add(x, y, z, 37, 55, 55);
    add(x, y, Math.sign(z) * 72, 37, 34, 55);
  }
  add(-30, -80, 0, 288, 43, 85);
  add(-35, -63, 0, 286, 21, 108);
  add(-28, -112, 0, 255, 32, 74);
  add(-173, -77, 0, 58, 80, 64);
  add(-213, -65, 0, 35, 51, 36);
  add(156, -83, 0, 111, 66, 64);
  add(217, -84, 0, 25, 30, 49);
  add(147, -119, 0, 65, 15, 35);
  add(-7, 66, 0, 313, 10, 24);
  add(162, 74, 0, 22, 34, 18);
  add(-71, 74, 0, 151, 27, 14);
  for (const d of sides) {
    add(-232, 21, 81 * d, 88, 24, 69);
    add(-254, 15, 120 * d, 48, 11, 28);
    add(-223, 33, 44 * d, 84, 47, 28);
    add(-244, 72, 52 * d, 71, 46, 24);
    add(-267, 103, 64 * d, 54, 28, 14);
    add(-275, 56, 48 * d, 16, 62, 13);
    add(-224, -27, 39 * d, 41, 58, 12);
  }
}
function berthHulls(add: Place) {
  add(-28, 13, 0, 355, 2 * (deck - 13), 211);
  add(-111, 39, -53, 74, 32, 53);
  add(-111, 35, 55, 67, 22, 49);
  add(-122, 63, 55, 35, 43, 29);
  add(-122, 94, 55, 12, 20, 12);
  add(54, 41, 55, 72, 37, 55);
  add(39, 40, -46, 27, 32, 67);
  add(38, 59, -37, 25, 14, 14);
  add(67, 38, -46, 25, 28, 68);
  for (let j = 0; j < 5; j++) add(165 + 29 * j, 13 - 2.05 * j, 0, 30, 27 - 4.1 * j, 39);
  // The lift shaft includes the loaded pallet throughout its stroke.
  add(145, 30, 0, 9, 12, 45);
  add(-28, 135, 0, 59, 223, 79);
  for (const k of sides) {
    add(stern, 44, 63 * k, 43, 41, 41);
    for (let i = 0; i < 4; i++) add(stern, 77 + i * 54, (53 - 8 * i) * k, 15, 55, 10);
    add(stern, 265, 24 * k, 23, 25, 14);
    add(bow, 49, 56 * k, 45, 51, 39);
    add(bow, 94, 48 * k, 36, 44, 21);
    for (const x of [-104, 3, 89]) add(x, 41, 98 * k, 7, 35, 5);
  }
  add(bow, 173, 0, 34, 122, 91);
  add(bow, 245, 0, 38, 25, 84);
  add(bow, 262, 0, 27, 18, 40);
}
function gateHulls(add: Place) {
  add(0, 0, 0, 324, 14, 139);
  add(0, 167, 0, 161, 24, 46);
  add(0, 152, 0, 112, 14, 27);
  for (const d of sides) {
    add(d * 94, 22, 0, 76, 44, 132);
    add(d * 83, 89, 0, 61, 101, 71);
    add(d * 92, 157, 0, 75, 43, 74);
    add(d * 99, 197, 0, 37, 40, 42);
    add(d * 110, 231, 0, 16, 27, 28);
    add(d * 140, 100, 0, 62, 34, 64);
    add(d * 131, 126, 0, 41, 19, 47);
    add(d * 131, 68, 0, 40, 28, 47);
    add(d * 155, 100, 46, 87, 90, 11);
    add(d * 145, 21, 0, 31, 29, 68);
    for (let j = 0; j < 3; j++) add(d * (22 + j * 32), 183 + j * 12, 0, 35, 18, 22);
  }
}
function eastHulls(add: Place) {
  add(0, 12, 0, 280, 2 * (quayLevel - 12), 217);
  // Multiple strips keep the outer corners off the circular flight deck.
  for (const z of [0, 28, -28, 45, -45]) {
    const width = z === 0 ? 111 : Math.abs(z) === 28 ? 99 : 63;
    add(0, 96, z, width, 2 * (padLevel - 96), z === 0 ? 39 : 19);
  }
  add(0, 55, 0, 104, 71, 105);
  add(-101, 39, -28, 65, 32, 76);
  add(-101, 93, -28, 44, 80, 51);
  add(-101, 139, -28, 71, 23, 67);
  add(-101, 169, -28, 47, 41, 47);
  add(-64, 94, -12, 49, 11, 24);
  add(-66, 41, 62, 102, 36, 28);
  add(98, 45, -57, 58, 41, 51);
  add(99, 46, 26, 70, 47, 80);
  add(98, 108, 26, 54, 75, 53);
  add(90, 151, 61, 32, 23, 237);
  add(90, 116, 115, 31, 54, 93);
  add(90, 192, 21, 28, 72, 32);
  add(90, 189, -17, 25, 58, 43);
  add(90, 186, 59, 25, 51, 48);
  add(90, 180, 100, 25, 38, 37);
  add(90, 168, 140, 25, 19, 46);
  add(80, 13, 249, 37, 23, 286);
  add(80, 19, 382, 57, 27, 61);
  add(23, 11, 385, 60, 21, 141);
  add(23, 31, 340, 45, 24, 31);
  add(23, 51, 339, 19, 17, 8);
  add(23, 29, 394, 29, 31, 66);
}
function beaconHulls(add: Place) {
  add(0, 19, 0, 92, 13, 93);
  add(0, 32, 0, 77, 15, 57);
  add(0, 61, 0, 14, 54, 12);
  add(0, 101, 0, 47, 26, 47);
  add(0, 127, 0, 67, 27, 63);
  add(0, 163, 0, 107, 57, 101);
  add(0, 201, 0, 85, 23, 81);
  add(0, 217, 0, 35, 13, 32);
}
export function trafficColliders(heightAt: HeightAt): readonly Collider[] {
  const rows: Collider[] = [];
  const anchor = (p: Vec3, y = 0): Vec3 => [p[0], y, p[2]];
  carrierHulls(local(rows, carrier, yaw));
  berthHulls(local(rows, anchor(carrier), yaw));
  gateHulls(local(rows, anchor(gate, gateDeck)));
  eastHulls(local(rows, anchor(harbor)));
  beaconHulls(local(rows, anchor(mast)));
  const { camps, buoys } = roadside(heightAt, allowsRock);
  for (const { x, y, z, yaw, fuel } of camps) {
    const add = local(rows, [x, y, z], yaw);
    add(0, 2, 0, 117, 10, 86);
    add(-24, 18, -17, 49, 22, 32);
    add(-37, 39, 22, 22, 73, 24);

    add(29, 22, 0, 40, fuel ? 36 : 29, 68);
  }
  for (const [x, z] of buoys) rows.push({ center: [x, 13, z], size: [17, 30, 17] });
  return rows;
}
