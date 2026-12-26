import type { Vec3 } from "./model.ts";
import { cruise, type Fleet, fixed, flagship, glide, type Lane, moored } from "./motion.ts";

const regatta: Vec3[] = [
  [1, 0.138, 0.023],
  [0.067, 0.357, 0.818],
  [0.07, 0.658, 0.541],
  [1, 0.493, 0.066],
];
const harbors = [
  [-316, 935, 0.719],
  [-237, 1530, 1],
] as const;
const voyages: Lane[] = [
  { x: -175, z: 164, rx: 49, rz: 71, speed: 0.034, phase: 0.073, size: 1.3 },
  { x: -308, z: 211, rx: 44, rz: 109, speed: -0.024, phase: 0.825, size: 1.081 },
  { x: -423, z: 561, rx: 36, rz: 78, speed: -0.024, phase: 0.546, size: 1.362 },
  { x: -523, z: 640, rx: 28, rz: 95, speed: 0.022, phase: 1.741, size: 0.942 },
  { x: -645, z: 913, rx: 50, rz: 83, speed: 0.034, phase: 1.13, size: 1.143 },
  { x: -432, z: 1168, rx: 54, rz: 83, speed: -0.031, phase: 0.694, size: 0.98 },
  { x: -404, z: 1416, rx: 54, rz: 98, speed: 0.022, phase: 1.082, size: 1.03 },
  { x: -366, z: 1762, rx: 32, rz: 74, speed: -0.034, phase: 0.371, size: 1.237 },
];
const runners: Lane[] = [
  { x: -157, z: 321, rx: 38, rz: 51, speed: 0.153, phase: 1.566, size: 1.06 },
  { x: -355, z: 736, rx: 31, rz: 32, speed: -0.125, phase: 0.291, size: 1.194 },
  { x: -341, z: 813, rx: 26, rz: 18, speed: 0.172, phase: 2.73, size: 0.843 },
  { x: -313, z: 1661, rx: 34, rz: 75, speed: -0.113, phase: 1.116, size: 1.214 },
];
export const routes = [flagship, ...voyages, ...runners] as const;
export function boating(
  yacht: Fleet,
  far: Fleet,
  bow: Fleet,
  sloop: Fleet,
  sails: Fleet,
  launch: Fleet,
  spray: Fleet,
  foam: Fleet,
) {
  yacht.add("yacht", cruise(flagship), 473);
  far.add("distant", cruise(flagship), 1570, 473);
  bow.add("breakers", cruise(flagship, true), 795);
  for (const [i, lane] of voyages.entries()) {
    const pose = cruise(lane, false, 0.106);
    sloop.add(`sloop/${i}`, pose, 1243);
    sails.add(`sails/${i}`, pose, 1243, 0, regatta[i % regatta.length]);
    spray.add(`ripples/${i}`, cruise(lane, true), 588);
  }
  for (const [i, lane] of runners.entries()) {
    launch.add(`runner/${i}`, cruise(lane), 768);
    foam.add(`wake/${i}`, cruise(lane, true), 584);
  }
}

export function marinas(piers: Fleet, sloops: Fleet, tenders: Fleet, buoys: Fleet, covers: Fleet) {
  for (const [n, [x, z, size]] of harbors.entries()) {
    piers.add(`jetty/${n}`, fixed(x, 0, z, 0, size), 768);
    for (let j = 0; j < 3; j++) {
      const target = z + (j - 1) * 19.8 * size;
      for (const side of [-1, 1]) {
        const s = side === 1;
        const id = `berth/${n}/${j}/${side}`;
        const X = x + size * (s ? -56.892 : -59.716),
          Z = target + side * 3.979 * size;
        const boat = moored(X, Z, s ? -1.523 : 1.582, size * (s ? 0.886 : 1.166));
        if (s) {
          sloops.add(id, boat, 743);
          covers.add(`${id}/cover`, boat, 623, 0, regatta[(j + n) % regatta.length]);
        } else tenders.add(id, boat, 621);
      }
    }
    for (let j = 0; j < 6; j++) {
      const X = x - (77.44 + 4.62 * Math.sin(j * 0.652)) * size;
      buoys.add(`buoy/${n}/${j}`, moored(X, z + (j - 2.5) * 16.537 * size, 0, size * 1.169), 395);
    }
  }
}

export function birds(gulls: Fleet, wings: Fleet) {
  // Keep the inland turn clear of the hillside shops and above the banked road.
  const flocks = [
    [-66, 58, 164, 6],
    [-153, 31, 439, 7],
    [-263, 35, 687, 5],
    [-341, 29, 939, 6],
    [-268, 39, 1271, 5],
    [-270, 20, 1607, 7],
  ];
  for (const [i, [x, y, z, n]] of flocks.entries())
    for (let j = 0; j < n; j++) {
      const id = `${i}/${j}`;
      gulls.add(`gull/${id}`, glide(x, y, z, j), 335);
      for (const sign of [-1, 1]) wings.add(`wing/${id}/${sign}`, glide(x, y, z, j, sign), 335);
    }
}
