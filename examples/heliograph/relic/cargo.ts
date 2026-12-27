import { multiply, transform, type Vec3 } from "@crystal/geometry";
import type { Collider } from "../flight/terrain.ts";
import { keel, onboard, wrecks } from "./carrier.ts";
import { ash, bone, Frame, iron, model, ore, rust, sides, world, type Yard, yaw } from "./yard.ts";

const pitch = 6.79;
const stains: Vec3[] = [
  [0.821, 0.197, 0.082],
  [0.031, 0.233, 0.255],
  [0.958, 0.413, 0.048],
  [0.157, 0.181, 0.176],
  [0.713, 0.65, 0.523],
];

const manifests = [
  [
    [-11, -16.1, 3],
    [-11, -4.7, 5],
    [-11, 6.71, 4],
    [13, 6.71, 5],
    [13, 18, 4],
    [13, -16, 2],
    [37, 17, 2],
    [37, 5.6, 3],
    [37, -6, 4],
    [61, 0, 3],
    [61, -11.41, 1],
  ],
  [
    [-70, -16, 4],
    [-70, -4.6, 2],
    [-70, 17.5, 3],
    [-46, 17.5, 4],
    [-22, 17.5, 2],
    [27, -15.6, 3],
    [27, -4, 2],
  ],
];

const pallets = [
  [1258, 42.5, 280, 3],
  [1282, 42.5, 280, 2],
  [1306, 42.5, 280, 4],
  [1330, 42.5, 280, 3],
  [1354, 42.5, 280, 1],
  [1258, 42.5, 293, 1],
  [1282, 42.5, 293, 2],
  [1330, 42.5, 293, 3],
  [1392, 42.5, 308, 2],
  [1416, 42.5, 308, 4],
  [1440, 42.5, 308, 1],
  [1464, 42.5, 308, 2],
  [987, 64, 271, 2],
  [1011, 64, 271, 3],
  [1035, 64, 271, 2],
  [1100, 64, 271, 2],
];
function container(fine: boolean) {
  const f = new Frame();
  f.block([0, 0, 0], fine ? [22.2, 6.51, 10.51] : [22.72, 6.69, 10.7], [0.73, 0.76, 0.81, 0.7]);
  if (!fine) return f.finish();
  for (const d of sides) {
    f.block([0, 3.02, d * 5.16], [22.61, 0.66, 0.65], bone);
    f.block([0, -3.1, d * 5.16], [22.61, 0.61, 0.63], ash);
    f.block([d * 11.17, 0, 0], [0.47, 6.76, 10.72], ash);
    for (const k of sides) {
      f.block([d * 11.44, 0, k * 3], [0.31, 5.84, 0.4], iron);
      f.block([d * 11.45, 0, k * 0.61], [0.33, 5.74, 0.58], bone);
    }
  }
  for (let i = 0; i < 9; i++) {
    const x = -10 + i * 2.5;
    f.block([x, 0.01, 0], [0.39, 6.76, 10.86], i === 0 ? ash : bone);
  }
  return f.finish();
}
export function freightHulls(hulls: Collider[]) {
  for (const [x, y, z, n] of pallets)
    hulls.push({ center: world(x, y + n * pitch * 0.5, z), size: [22.93, n * pitch, 10.85], yaw });
  for (const [j, p] of wrecks.entries()) {
    const add = onboard(p, hulls);
    for (const [x, z, n] of manifests[j])
      add([x, -16.5 + n * pitch * 0.5, z], [22.93, n * pitch, 10.85]);
  }
}

function fracture(p: (typeof wrecks)[number]) {
  const f = new Frame();
  const [x, w, h, y] = p.sections[p.bow ? 0 : p.sections.length - 1];
  const direction = p.bow ? -1 : 1;
  const u = x - 5 * direction;
  f.block([u, -h * 0.5, 0], [8, h + y, w * 1.72], iron);
  f.block([x, -h * 0.73, 0], [6.42, h * 0.43, w * 1.13], ore);
  for (let j = 0; j < 8; j++) {
    const z = (j - 3.5) * w * 0.239;
    const top = y - 2 - ((j * 5) % 13);
    f.beam([u, -h * 0.78, z], [x + direction * 3, top, z - 0.91], 2.13, 2.38, rust);
    f.beam(
      [x, -h * 0.78, z],
      [x + direction * (4 + ((j * 2) % 5)), top - 2, z + 1.32],
      1.41,
      1.14,
      ash,
    );
    f.block([x, top, z], [8.2, 2.76, 3.58], ore, 0, [j * 0.12, 0.13 * j, j * 0.61]);
    f.block([x, y - 0.35, z], [5.91, 1.61, 6.55], ash, 0, [j * 0.19, -0.43, 0.34 * j]);
    if (j % 2 === 0)
      f.beam([u, -h * 0.5, z], [x + direction * 9, -h * 0.6, z + 2.78], 2.52, 2.52, bone);
  }
  for (const s of sides) {
    f.block([u, -h * 0.39, s * w * 0.92], [9, h * 0.6, 3], ore);
    f.block([u, -h * 0.21, s * w * 0.9], [11, 4.32, 4.8], rust, 0, [0, 0.19, 0.25]);
    f.pipe(
      [
        [x, y, s * w * 0.72],
        [x + direction * 5, y - 3, s * w * 0.58],
        [x + direction * 9, y - 11, s * w * 0.62],
        [x + direction * 7, y - 17, s * w * 0.46],
      ],
      0.61,
      ash,
      6,
    );
  }
  return f.finish();
}
export function cargo(yard: Yard, fine = true) {
  const items = [];
  for (const [j, p] of wrecks.entries()) {
    const matrix = keel(p);
    if (fine) yard.add(fracture(p), [matrix]);
    for (const [x, z, n] of manifests[j])
      for (let i = 0; i < n; i++)
        items.push(multiply(matrix, transform([x, -16.5 + (i + 0.5) * pitch, z])));
  }
  for (const [x, y, z, n] of pallets)
    for (let i = 0; i < n; i++) items.push(model(x, y + (i + 0.5) * pitch, z));
  const row = yard.add(container(fine), items);
  for (const [i, item] of row.instances.entries())
    item.tint = stains[(i * 7 + Math.floor(i / 3)) % 5];
}
