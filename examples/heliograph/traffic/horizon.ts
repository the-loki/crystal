import { surface, transform } from "@crystal/geometry";
import { envelope as balloon } from "./beacon.ts";
import { bow, stern } from "./dock.ts";
import { pods } from "./engines.ts";
import { gateDeck } from "./gate.ts";
import { envelope } from "./lift.ts";
import {
  across,
  amber,
  axial,
  ceramic,
  cobalt,
  concrete,
  Frame,
  frost,
  gate,
  harbor,
  iron,
  ivory,
  type Landing,
  mast,
  orange,
  petrol,
  sides,
  steel,
  windowpane,
} from "./routes.ts";
import { fins } from "./tail.ts";

export function distantCarrier(yard: Landing) {
  yard.add(surface(54, 32, envelope, ivory), undefined, 2000);
  fins(yard, true);
  const f = new Frame();
  f.block([-35, -73, 0], [318, 45, 74], petrol);
  f.block([-35, -89, 0], [298, 6.11, 77], orange);
  f.block([-176, -79, 0], [53, 54, 53], steel);
  f.block([158, -78, 0], [125, 57, 56], ivory);
  f.block([155, -108, 0], [91, 23, 42], petrol);
  for (const d of sides) {
    f.block([184, -86, d * 29], [79, 12.21, 6.1], petrol);
    for (const k of sides) {
      f.beam([bow + k * 12, -306, d * 53], [bow + k * 12, -124, d * 26], 7.8, 9.11, steel);
      f.block([k * 25.4 - 28, -234, d * 36], [1.91, 218, 1.91], iron);
    }
    for (let i = 0; i < 4; i++) {
      const h = -286 + 48 * i,
        z = d * (51 - 8 * i);
      f.block([bow, h, z], [39, 7.68, 18], petrol);
      f.block([bow, h, z + 9 * d], [25, 2.23, 3.81], amber);
      f.block([-112 + 63 * i, -97, d * 39], [4.61, 33, 4.31], iron);
      f.block([-112 + 63 * i, -88, d * 41], [3.17, 4.41, 3.81], amber);
    }
    f.block([220, -87, d * 11], [9, 4, 16], frost);
    f.block([-267, 113, d * 66], [34, 6, 9], orange);
    f.block([-282, 116, d * 66], [6, 3, 6], frost);
    f.block([-121, -341, d * 58], [76, 31, 56], petrol);
    f.block([bow, -328, d * 55], [41, 48, 41], concrete);
    f.beam([stern, -316, d * 57], [stern, -113, d * 24], 3.87, 4.31, iron);
    f.block([stern, -335, d * 58], [42, 34, 41], orange);
  }
  f.block([bow, -126, 0], [39, 21, 72], petrol);
  f.block([-28, -361, 0], [360, 18, 203], concrete);
  f.block([-111, -324, 54], [57, 56, 42], ivory);
  f.block([-111, -298, 54], [52, 13, 41], petrol);
  f.block([-28, -298, 0], [56, 28, 62], orange);
  f.block([47, -336, 0], [57, 33, 155], steel);
  f.block([41, -319, 0], [47, 11, 139], ivory);
  f.block([-93, 65, 0], [267, 4, 9], iron);
  for (const x of [-116, -61, 161]) {
    f.block([x, 70, 0], [9, 17, 7], steel);
    f.block([x, 80, 0], [5, 5, 6], amber);
  }
  for (let i = 0; i < 10; i++)
    f.block([-142.3 + 25.4 * i, -111, 0], [24, 29, 66], [ivory, cobalt, orange][i % 3]);
  for (const [x, y, z] of pods) {
    f.drum([x, y, z], 27, 31, petrol, 27, 12, across);
    f.drum([x + 10, y, z], 27.7, 6.67, orange, 27.7, 12, across);
    f.drum([x + 16, y, z], 20.16, 2.34, iron, 20.16, 12, across);
    f.block([x, y + 25, z], [18, 4.16, 9], ceramic);
    f.block([x, y + 26, z], [9, 4.43, 3.8], frost);
    f.beam([x, y, z], [x, -67, 0.37 * z], 16, 16, steel);
  }
  yard.add(f.finish());
}
export function distantGate(yard: Landing) {
  const f = new Frame();
  f.block([0, -3, 0], [304, 20, 133], concrete);
  f.block([0, 167, 0], [196, 18, 38], steel);
  f.block([0, 168, 0], [22, 21, 51], amber);
  for (const d of sides) {
    f.block([d * 96, 24, 0], [64, 44, 138], petrol);
    for (const k of sides) {
      f.beam([92 * d, 37, k * 37], [83 * d, 145, k * 19], 24, 26, steel);
      f.beam([110 * d, 37, k * 37], [104 * d, 146, k * 17], 17, 17, orange);
    }
    f.block([78 * d, 109, 0], [23, 16, 71], frost);
    f.block([93 * d, 163, 0], [65, 43, 59], orange);
    f.beam([91 * d, 179, 0], [112 * d, 224, 0], 16, 17, petrol);
    f.beam([112 * d, 219, 0], [14 * d, 170, 0], 2, 2, iron);
    f.block([112 * d, 222, 0], [14, 16, 31], amber);
    f.beam([113 * d, 64, 0], [158 * d, 99, 0], 14, 11, steel);
    f.drum([155 * d, 99, 0], 16, 82, petrol, 16, 10, axial);
  }
  yard.add(f.finish(), [transform([gate[0], gateDeck, gate[2]])]);
}
export function distantPort(yard: Landing) {
  const f = new Frame();
  f.block([0, 12, 0], [278, 22, 208], concrete);
  f.drum([0, 54, 0], 46, 63, steel, 37, 12);
  f.drum([0, 92, 0], 57, 18, petrol, 57, 24);
  f.block([-101, 82, -28], [43, 121, 49], steel);
  f.block([-59, 94, -12], [65, 9, 24], petrol);
  f.block([-101, 162, -28], [6, 34, 6], iron);
  f.block([-101, 183, -28], [36, 5, 7], frost);
  f.drum([0, 90, 0], 57.8, 5.16, orange, 57.8, 16);
  for (const x of [-102, -67, -32]) f.drum([x, 42, 62], 13.61, 38, ceramic, 13.61, 9);
  f.block([90, 117, 112], [24, 49, 17], iron);
  f.block([90, 94, 112], [26, 17, 18], amber);
  f.block([95, 41, -56], [52, 38, 48], orange);
  f.block([90, 224, 16], [27, 7, 15], frost);
  f.drum([-101, 136, -28], 36, 16, windowpane, 35, 10);
  f.drum([-101, 154, -28], 23, 28, orange, 13, 10);
  f.block([97, 43, 26], [71, 51, 83], petrol);
  f.block([90, 116, 26], [28, 88, 29], steel);
  f.block([90, 153, 57], [28, 18, 233], orange);
  f.beam([90, 151, 34], [90, 224, 16], 13, 19, orange);
  f.beam([90, 159, 164], [90, 223, 16], 2, 3, iron);
  f.block([80, 13, 246], [39, 17, 282], petrol);
  for (const z of [122, 206, 290, 374]) f.block([80, 26, z], [36, 3, 6], amber);
  f.block([29, 4, 382], [57, 24, 137], orange);
  f.block([26, 24, 359], [42, 31, 79], ivory);
  yard.add(f.finish(), [transform([harbor[0], 0, harbor[2]])]);
}
export function distantKite(yard: Landing) {
  const f = new Frame();
  f.drum([0, -53, 0], 9, 18, orange, 15, 12);
  f.drum([0, -89, 0], 8, 56, steel, 3, 7);
  f.drum([0, -125, 0], 45, 23, petrol, 23, 10);
  f.drum([0, 63, 0], 9, 9, frost, 5, 10);
  for (const d of sides) {
    f.block([0, 22, d * 49], [8, 5, 7], frost);
    f.block([d * 49, 22, 0], [7, 5, 8], frost);
    f.block([d * 22, -122, 0], [18, 12, 25], orange);
    f.block([0, -35, d * 24], [9, 6, 8], amber);
  }
  yard.add(surface(32, 16, balloon, ivory), [transform(mast)], 2012);
  yard.add(f.finish(), [transform(mast)]);
}
