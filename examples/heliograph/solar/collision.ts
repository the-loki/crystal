import type { Vec3 } from "@crystal/geometry";
import { courts, gantry, runout, sights, slope } from "./apron.ts";
import { towers } from "./cooling.ts";
import { instruments } from "./domes.ts";
import { belts, receiver, spacing } from "./field.ts";
import { origin, solarSite, tau, yaw } from "./frame.ts";

interface Collider {
  center: Vec3;
  size: Vec3;
  yaw?: number;
}
type Box = (
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  depth: number,
  angle?: number,
) => void;

function mount(box: Box) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const place: Box = (x, y, z, w, h, d) => box(c * x + s * z, y, c * z - s * x, w, h, d, yaw);
  for (const side of [-1, 1]) {
    place(side * 274, 22, 0, 201, 44, 314);
    place(side * 258, 79, 0, 175, 76, 293);
    place(side * 234, 161, 0, 147, 93, 221);
    place(side * 222, 259, 0, 94, 110, 170);
    place(side * 215, 361, 0, 89, 116, 106);
    place(side * 315, 133, 0, 81, 184, 108);
    place(side * 281, 283, 0, 74, 152, 94);
  }
  place(-281, 403, 0, 31, 101, 36);
  place(-281, 484, 0, 12, 68, 12);
  place(0, 124, -26, 389, 47, 61);
}

// Cover the complete tilt range, keeping a clear flight line through the bore.
function rim(box: Box) {
  for (const s of [-1, 1]) {
    for (const [a, b, inner, outer] of [
      [0, 37, 70, 194],
      [37, 58, 58, 192],
      [58, 78, 34, 184],
      [78, 124, 0, 176],
      [124, 159, 0, 153],
      [159, 192, 0, 112],
    ]) {
      const x = (s * (a + b)) / 2;
      if (!inner) box(x, 368, 0, b - a, outer * 2, 219);
      else
        for (const k of [-1, 1])
          box(x, 368 + k * (inner + outer) * 0.5, 0, b - a, outer - inner, 246);
    }
    box(s * 51, 562, -47, 102, 84, 146);
    box(s * 135, 528, -49, 66, 66, 141);
    box(s * 118, 475, -136, 73, 99, 53);
  }
}

function utilities(box: Box) {
  box(11, 512, -140, 198, 121, 63);
  box(-507, 15, -57, 34, 30, 130);
  box(-487, 8, -252, 59, 16, 31);
  box(-457, 14, 141, 27, 28, 69);
  for (const [x, z, k] of towers) {
    box(x, 23 * k, z, 103 * k, 46 * k, 103 * k);
    box(x, 76 * k, z, 73 * k, 63 * k, 73 * k);
  }
  for (const {
    pivot: [x, , z],
    scale: k,
  } of instruments) {
    box(x - origin[0], 47 * k, z - origin[2], 172 * k, 94 * k, 172 * k);
    box(x - origin[0], 132 * k, z - origin[2], 217 * k, 83 * k, 209 * k);
  }
  const x = receiver[0] - origin[0],
    z = receiver[2] - origin[2];
  box(x, 17, z, 113, 34, 113);
  box(x, 104, z, 72, 148, 72);
  box(x, 236, z, 52, 121, 52);
  box(x, 352, z, 73, 146, 73);
  box(x, 428, z, 12, 42, 12);
  box(x + 110, 25, z, 112, 51, 131);
  for (const [u, v] of [
    [8, 151],
    [11, 230],
    [88, 132],
    [95, 219],
  ])
    box(x + u, 24, z + v, 59, 48, 64);
  box(x + 51, 15, z + 117, 40, 30, 147);
}
function campus(box: Box) {
  const deck = solarSite[1] - origin[1],
    z = solarSite[2] - origin[2];
  box(0, 25, z, 64, 50, 64);
  box(0, 60, z, 71, 2 * (deck - 60), 71);
  box(-198, 21, 272, 185, 42, 132);
  box(-198, 44, 272, 124, 15, 134);
  box(-198, 4, 357, 191, 8, 53);
  box(183, 21, 278, 184, 42, 135);
  box(183, 52, 272, 200, 32, 114);
  box(225, 81, 254, 36, 30, 46);
  box(304, 54, 287, 119, 16, 27);
  for (const { x, z, height } of courts) {
    for (let step = 0; step < 4; step++) {
      const top = height - ((height - 0.27) * step) / 4;
      box(x, top / 2, z + ((step + 0.5) * slope) / 4, 162, top, slope / 4);
    }
    box(x, 0.135, z + (runout + slope) / 2, 162, 0.27, runout - slope);
  }
  for (const side of [-1, 1]) box(gantry.x + side * 60, 13, gantry.z, 6, 26, 36);
  box(gantry.x, 30, gantry.z, 143, 12, 14);
  for (const [x, z] of sights) box(x, 6, z, 8.5, 12, 8.5);
  box(gantry.x + gantry.lift, 12, gantry.z, 21, 24, 9);
  for (const x of [285, 337]) box(x, 24, 287, 6, 48, 13);
}

function mirrorFields(box: Box) {
  const angle = tau / 24;
  for (const [start, count] of belts) {
    const end = start + (count - 1) * spacing;
    for (let i = 0; i < 24; i++) {
      const a = (i + 0.5) * angle,
        dx = Math.sin(a),
        dz = Math.cos(a);
      // Align the two boxes flanking each cardinal road with that road.
      // A straight low approach stays open across all three belts.
      if (i % 6 === 0 || i % 6 === 5) {
        const near = start * Math.cos(angle) - 26,
          far = end + 26;
        const left = 37,
          right = end * Math.sin(angle) + 26;
        const x = Math.sign(dx),
          z = Math.sign(dz);
        if (Math.abs(dx) < Math.abs(dz))
          box((x * (left + right)) / 2, 15, (z * (near + far)) / 2, right - left, 30, far - near);
        else
          box((x * (near + far)) / 2, 15, (z * (left + right)) / 2, far - near, 30, right - left);
        continue;
      }
      const near = start * Math.cos(angle * 0.5) - 26,
        far = end + 26;
      const r = (near + far) / 2;
      box(dx * r, 15, dz * r, 2 * (end * Math.sin(angle * 0.5) + 26), 30, far - near, a);
    }
  }
}
export function solarColliders(): readonly Collider[] {
  const rows: Collider[] = [];
  const add: Box = (x, y, z, w, h, d, angle = 0) => {
    rows.push({
      center: [origin[0] + x, origin[1] + y, origin[2] + z],
      size: [w, h, d],
      yaw: angle,
    });
  };
  mount(add);
  rim(add);
  utilities(add);
  campus(add);
  mirrorFields(add);
  return rows;
}
