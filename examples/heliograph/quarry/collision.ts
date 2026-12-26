import type { Vec3 } from "@crystal/renderer";
import { transferLine } from "./conveyor.ts";
import { district } from "./district.ts";
import { sides, tau } from "./draft.ts";
import { diggers } from "./excavator.ts";
import { galleries } from "./pipes.ts";
import { dykeYaw, pits, ponds, shore } from "./pond.ts";
import { pump, pylons } from "./pump.ts";
import { course } from "./road.ts";
import { portals } from "./shoulder.ts";
import { stackerPose, stackers } from "./stacker.ts";
import { heaps } from "./stock.ts";
import { quarryHeight, quarrySite } from "./terrain.ts";

export interface QuarryCollider {
  center: Vec3;
  size: Vec3;
  yaw?: number;
}
const [cx, , cz] = quarrySite;
function grade(x: number, z: number) {
  return quarryHeight(cx + x, cz + z);
}

class Hulls {
  readonly boxes: QuarryCollider[] = [];
  box([x, y, z]: Vec3, size: Vec3, yaw = 0) {
    this.boxes.push({ center: [x + cx, y, z + cz], size, yaw });
  }
  ground(x: number, z: number, size: Vec3, yaw = 0) {
    this.box([x, grade(x, z) + size[1] * 0.5, z], size, yaw);
  }
  frame(x: number, z: number, yaw: number, k = 1) {
    const y = grade(x, z),
      c = k * Math.cos(yaw),
      s = k * Math.sin(yaw);
    return ([u, v, w]: Vec3, [width, height, depth]: Vec3) => {
      this.box(
        [x + u * c + w * s, y + v * k, z + w * c - u * s],
        [width * k, height * k, depth * k],
        yaw,
      );
    };
  }
  span([x, y, z]: Vec3, [u, h, v]: Vec3, width: number, height: number) {
    const dx = u - x,
      dy = h - y,
      dz = v - z;
    const count = Math.ceil(Math.abs(dy) / 20) || 1;
    const length = Math.hypot(dx, dz) / count;
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      this.box(
        [x + t * dx, y + t * dy, z + t * dz],
        [width, height + Math.abs(dy) / count, length + 0.4],
        Math.atan2(dx, dz),
      );
    }
  }
}

function extraction(out: Hulls) {
  for (const [x, z, yaw, k] of diggers) {
    const box = out.frame(x, z, yaw, k);
    box([0, 26, 0], [119, 52, 79]);
    box([5, 78, 0], [57, 60, 57]);
    box([11, 137, 0], [28, 82, 42]);
    box([124, 66, 0], [208, 33, 41]);
    box([252, 65, 0], [106, 107, 21]);
    box([252, 65.5, 0], [48, 125, 18]);
    box([-87, 62, 0], [146, 26, 46]);
    box([-81, 100, 0], [29, 57, 34]);
    box([-164, 71, 0], [78, 49, 56]);
  }
  const shaft = out.frame(-202, 127, -0.29);
  shaft([-68, 22, 0], [50, 44, 73]);
  shaft([0, 7, 0], [58, 14, 53]);
  shaft([0, 133, 0], [44, 41, 41]);
  shaft([0, 152, 0], [26, 29, 33]);
  for (const s of sides) {
    shaft([s * 16, 62, 0], [12, 107, 32]);
    shaft([-32, 73, s * 22], [17, 86, 6]);
  }
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) * tau) / 8;
    out.ground(67.32 * Math.sin(a), 67.32 * Math.cos(a), [11, 13.4, 10], a);
  }
}
function haulage(out: Hulls) {
  for (const p of portals(course())) {
    const box = out.frame(p.x, p.z, Math.atan2(p.dx, p.dz));
    for (const s of sides) box([21 * s, 11, 0], [3.2, 22, 6]);
    box([0, 18.8, 0], [46, 7.4, 4.4]);
  }
  for (let i = 0; i < transferLine.length - 1; i++) {
    const a = transferLine[i],
      b = transferLine[i + 1];
    const [x, y, z] = a;
    out.ground(x, z, [20, y - grade(x, z) + 10, 15], Math.atan2(b[0] - x, b[2] - z));
    out.span(a, b, 17, 11);
  }
  for (const [[x, y, z], [u, h, v]] of galleries)
    out.span([x, y + 365, z], [u, h + 365, v], 14, 11.6);
  out.box([-933, 408, 2171], [29, 42, 24]);
}
function districtHulls(out: Hulls) {
  for (const [name, lots] of Object.entries(district)) {
    for (const [x, z, w, h, d] of lots) {
      const factor =
        name === "stack" ? 0.48 : name === "silo" ? 0.818 : name === "cooler" ? 0.712 : 0.93;
      out.ground(x, z, [w * factor, h * 0.965, d * factor]);
      if (name === "stack") out.ground(x, z, [w * 0.76, h * 0.29, d * 0.76]);
    }
  }
  for (const [x, z, w, h, d, yaw] of heaps) out.ground(x, z, [w * 0.593, h * 0.77, d * 0.573], yaw);
  for (const [x, z, index] of stackers) {
    const { scale, length, yaw } = stackerPose(x, z, index);
    const k = Math.sqrt(scale);
    out.ground(x, z, [56 * k, 72 * scale, (46 * length) / 220], yaw);
    const height = grade(x, z);
    for (const t of [0.25, 0.75]) {
      out.box(
        [
          x + Math.sin(yaw) * length * t,
          height + (49 + 61 * t) * scale,
          z + Math.cos(yaw) * length * t,
        ],
        [17 * k, 42.1 * scale, length * 0.501],
        yaw,
      );
    }
  }
  for (const [x, z, w, d] of ponds) out.ground(...shore(x, z), [w, 5, d], dykeYaw);
  for (const [x, z] of pits) out.ground(...shore(x, z), [132, 32, 132], dykeYaw);
  for (const [x, z] of pylons) out.ground(...shore(x, z), [18, 92, 18], dykeYaw);
  out.ground(...shore(...pump), [189, 43, 81], dykeYaw);
}

export function quarryColliders(): readonly QuarryCollider[] {
  const hulls = new Hulls();
  extraction(hulls);
  haulage(hulls);
  districtHulls(hulls);
  return hulls.boxes;
}
