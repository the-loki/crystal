import type { Vec3 } from "@crystal/geometry";
import { halfDeck, halfSpan, roadHeight, sides, tau, world, yaw } from "./alignment.ts";
import { cableEnd, height } from "./suspension.ts";
import { rope, track } from "./tram.ts";
import { apronHeight, cliff } from "./weather.ts";

interface Hull {
  center: Vec3;
  size: Vec3;
  yaw?: number;
}
type Box = (
  u: number,
  y: number,
  v: number,
  w: number,
  h: number,
  d: number,
  turn?: number,
) => void;

function towers(box: Box, u: number) {
  for (const k of sides) {
    box(u, 177, 48 * k, 68, 354, 52);
    box(u, 388, 42 * k, 51, 106, 35);
    box(u, 490, 43 * k, 44, 109, 35);
    box(u, 577, 37 * k, 32, 81, 31);
    box(u, 637, 34 * k, 29, 77, 30);
    box(u, 684, 32 * k, 42, 46, 27);
    box(u, 719, 32 * k, 10, 38, 6);
  }
  box(u, 384, 0, 29, 109, 85);
  box(u, 635, 0, 21, 66, 67);
  box(u, 403, 84, 17, 24, 59);
  box(u, 193, track, 47, 386, 53);
  box(u, 410, track, 96, 21, 48);
  box(u, 420, track, 54, 79, 57);
  box(u, 465, track, 42, 12, 52);
}

function portal(box: Box, k: number) {
  box(k * 794, 376, 0, 166, 147, 85);
  box(k * 801, 418, 0, 208, 62, 84);
  box(k * 854, 482, 0, 82, 70, 76);
  box(k * 792, 475, 0, 154, 60, 57);
  box(k * 750, 519, 0, 49, 40, 79);
  box(k * 779, 504, 0, 104, 16, 70);
  for (const s of sides) {
    box(k * 747, 412, 36 * s, 74, 153, 29);
    box(k * 736, 496, 33 * s, 52, 28, 22);
  }
}

// A hanger is too thin to see at speed. Keep both vertical suspension planes solid.
function cable(box: Box, side: number) {
  const stations = [
    0,
    112,
    176,
    240,
    288,
    336,
    384,
    416,
    448,
    480,
    512,
    544,
    576,
    608,
    640,
    672,
    704,
    cableEnd,
  ];
  for (let i = 1; i < stations.length; i++) {
    const a = stations[i - 1],
      b = stations[i];
    const top = Math.max(height(a), height(b)) + 4;
    const base = roadHeight - 4;
    for (const k of sides)
      box(k * (a + b) * 0.5, (base + top) * 0.5, side * 30, b - a, top - base, 7.3);
  }
}

function inspection(box: Box) {
  // The cars move in opposite directions. Reserve their swept volume beneath the track.
  for (let i = -6; i < 6; i++) {
    const a = (i * halfSpan) / 6,
      b = ((i + 1) * halfSpan) / 6;
    const low = Math.min(rope(a), rope(b)) - 20.4;
    const high = Math.max(rope(a), rope(b)) + 1.4;
    box((a + b) * 0.5, (low + high) * 0.5, track, b - a, high - low, 28);
  }
}
function weather(box: Box) {
  box(-611, 357, -105, 197, 51, 38);
  box(-486, 368, cliff, 106, 22, 93);
  box(-496, 299, cliff, 109, 131, 92);
  box(-halfSpan, 403, cliff, 62, 88, 65);
  box(-halfSpan, 467, cliff, 78, 66, 73);
  box(-halfSpan, 500, cliff, 69, 2 * (apronHeight - 500), 69);
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12;
    box(-halfSpan + 57 * Math.sin(a), 494, cliff + 57 * Math.cos(a), 31, 54, 29, a);
  }
  box(-halfSpan, 454, -94, 17, 26, 81);
  box(-611, 324, -238, 91, 111, 91);
  box(-611, 414, -238, 74, 75, 74);
  box(-611, 495, -238, 86, 86, 86);
  box(-677, 371, -148, 101, 72, 77);
  box(-585, 352, -154, 134, 122, 76);
  box(-623, 409, -157, 212, 26, 78);
  box(-709, 407, -88, 54, 111, 70);
  box(-712, 433, -62, 58, 7, 77);
  box(-546, 384, -258, 42, 77, 133);
}

export function gorgeColliders(): readonly Hull[] {
  const out: Hull[] = [];
  const box: Box = (u, y, v, w, h, d, turn = 0) =>
    out.push({ center: world(u, y, v), size: [w, h, d], yaw: yaw + turn });
  box(0, 469, 0, 2 * halfDeck, 41, 55);
  for (const side of sides) {
    box(0, 490, side * 22.4, 2 * halfDeck, 8.6, 5.36);
    cable(box, side);
    portal(box, side);
    towers(box, side * halfSpan);
  }
  weather(box);
  inspection(box);
  return out;
}
