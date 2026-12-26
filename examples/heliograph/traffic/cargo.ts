import type { Vec3 } from "@crystal/geometry";
import {
  amber,
  ceramic,
  coal,
  Frame,
  iron,
  ivory,
  type Landing,
  moored,
  orange,
  sides,
  steel,
  yellow,
} from "./routes.ts";

const colors: Vec3[] = [
  [0.098, 0.288, 0.362],
  [0.868, 0.169, 0.042],
  [0.936, 0.929, 0.824],
  [0.049, 0.146, 0.184],
  [0.865, 0.42, 0.094],
];

function pallet() {
  const f = new Frame();
  f.block([0, 0, 0], [22.66, 26.71, 18.79], ivory, 0.81);
  for (const z of sides) {
    for (const x of sides) {
      f.block([x * 10.99, 0, z * 9.24], [1.78, 27.51, 1.82], iron);
      f.block([x * 10.99, 0, z * 9.99], [0.61, 26.43, 0.61], steel);
      f.block([x * 9.51, -1.13, z * 9.57], [0.48, 13.36, 0.57], iron);
    }
    f.block([-4.83, 8.41, z * 9.51], [8.6, 3.18, 0.57], steel);
    f.block([-6.51, 8.41, z * 9.73], [3.7, 1.99, 0.37], coal);
    f.block([6.54, -9.88, z * 9.57], [4.16, 1.66, 0.53], iron);
    f.block([z * 5.79, -13.34, 0], [1.37, 1.17, 18.83], iron);
    for (const y of sides) f.block([0, y * 12.94, z * 9.34], [22.71, 1.69, 1.55], iron);
  }
  return f.finish();
}
function rack() {
  const f = new Frame();
  f.block([0, -96, 0], [4.16, 4.67, 73.84], iron);
  for (const k of sides) {
    f.block([0, -111, 35.1 * k], [3.7, 34.11, 3.16], coal);
    f.block([0, -106, 36.81 * k], [2.33, 18.69, 1.59], ceramic);
    f.block([0, -121, 35.1 * k], [4.38, 5.67, 4.23], orange);
    f.block([0, -121, 37.43 * k], [2.03, 1.06, 0.703], amber);
    f.block([0, -127, 34.73 * k], [5.04, 2.41, 5.8], steel);
    f.block([0, -126.49, 32.53 * k], [3.81, 2.51, 3.93], yellow);
  }
  return f.finish();
}
export function freight(yard: Landing) {
  yard.add(
    rack(),
    Array.from({ length: 11 }, (_, i) => moored(-155 + i * 25.4)),
    2001,
    6480,
  );
  const crates = yard.add(
    pallet(),
    Array.from({ length: 30 }, (_, i) =>
      moored(-142.3 + 25.4 * Math.floor(i / 3), -111.61, ((i % 3) - 1) * 21.8),
    ),
    2004,
    8710,
  );
  for (const [j, crate] of crates.instances.entries()) {
    crate.tint = colors[(11 * j + Math.floor(j / 6) * 3 + Math.floor(j / 3)) % colors.length];
  }
}
