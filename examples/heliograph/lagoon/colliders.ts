import { transformPoint } from "@crystal/geometry";
import type { Vec3 } from "@crystal/renderer";
import { link } from "./channel.ts";
import { narrowsHulls } from "./narrows.ts";
import { bearing, center, mast, yaw } from "./observatory.ts";
import { beds, shoreline } from "./pans.ts";
import { pose } from "./parts.ts";
import { arms, quay } from "./works.ts";

interface Hull {
  center: Vec3;
  size: Vec3;
  yaw?: number;
}

function hulls(output: Hull[], model = pose(), rotation = 0) {
  return (center: Vec3, size: Vec3, yaw = 0) => {
    output.push({ center: transformPoint(model, center), size, yaw: yaw + rotation });
  };
}

type Block = ReturnType<typeof hulls>;

// Four inscribed bars approximate a circular caisson without square corners.
function pier(block: Block, h: number, r: number, depth: number) {
  for (let i = 0; i < 4; i++) block([0, h, 0], [1.83 * r, depth, 0.79 * r], (i * Math.PI) / 4);
}

function deck(block: Block, x: number, z: number, start: number, end: number) {
  const length = Math.hypot(x, z),
    span = length - start - end;
  const ratio = (start + span * 0.5) / length;
  block([x * ratio, 4.55, z * ratio], [11.4, 4.16, span], Math.atan2(x, z));
}

function tower(hub: Block) {
  pier(hub, 2.5, 47, 6.7);
  pier(hub, 13.5, 24, 17);
  pier(hub, 26.5, 34, 15);
  hub([0, 39, 0], [15, 10, 15]);
  for (const side of [-1, 1]) hub([side * 11, 37, 0], [7, 4, 14]);
  for (const side of [-1, 1]) {
    const { height, rib } = mast(side);
    for (let y = 6; y < height; y += 12) {
      const span = Math.min(12, height - y);
      const radius = 1 - y / height;
      hub(rib(y + span * 0.5, 0, 0), [10.8 + 14 * radius, span, 11.5 + 12 * radius]);
    }
    hub([side * 39, 5, 0], [22, 11, 21]);
    hub([side * 53, bearing, 1.3], [25, 13, 14]);
    hub([0, bearing + side * 39.5, 1.3], [33, 6.2, 8]);
    hub([side * 39.5, bearing, 1.3], [6.2, 33, 8]);
    for (const half of [-1, 1]) hub([side * 28, bearing + half * 28, 1.3], [13, 13, 8]);
  }
  hub([0, bearing, 1.3], [16, 16, 11]);
}

function works(plant: Block) {
  plant([0, 2.4, 0], [204, 6.2, 100]);
  plant([-6, 16, -7], [20, 22, 69]);
  plant([-74, 8, 23], [48, 6, 15]);
  plant([94, 6.4, 0], [10, 2.9, 88]);
  plant([0, 51, 0], [10, 46, 11]);
  plant([23, 51, 0], [143, 8, 8]);
  plant([-39, 44, 0], [17, 9.5, 11]);
  for (let i = 0; i < 6; i++) {
    const height = i < 3 ? 36 : 25;
    plant([-83 + (i % 3) * 26, 6 + height / 2, i < 3 ? -31 : -6], [18, height, 18]);
  }
  for (const x of arms) {
    plant([x, 14.5, 66], [28, 26, 10]);
    plant([x, 11, 51], [9, 12, 18]);
  }
  for (let i = 0; i < 3; i++) plant([24 + i * 24, 10, -8], [24, 14, 55]);
  for (let i = 0; i < 12; i++) plant([0, 6 + (i + 0.5) * 2.2, -208 + 15.3 * i], [10, 4.1, 15.4]);
}

function terraces(block: Block) {
  for (const { x, z, depth } of beds) {
    for (let i = 1; i < x.length; i++) {
      const mid = z + depth / 2;
      const [ax, , az] = shoreline(x[i - 1], mid, 0);
      const [bx, , bz] = shoreline(x[i], mid, 0);
      const angle = Math.atan2(az - bz, bx - ax);
      const center = shoreline(0.5 * (x[i - 1] + x[i]), mid, 0.8);
      block(center, [Math.hypot(ax - bx, az - bz), 2.33, depth], angle);
    }
  }
}

export function lagoonColliders(): readonly Hull[] {
  const out: Hull[] = narrowsHulls();
  const block = hulls(out);
  pier(block, 2.5, 46, 5.68);
  deck(block, center[0], center[2], 44, 47);
  deck(block, quay[0], quay[2], 44, 96);
  tower(hulls(out, pose(center, yaw), yaw));
  works(hulls(out, pose(quay)));
  terraces(block);
  for (const [x, y, z] of link) block([x, y * 0.5, z], [1.6, y, 1.6]);
  return out;
}
