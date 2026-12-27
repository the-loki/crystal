import { ice, warm } from "./lamps.ts";
import type { Build } from "./lift.ts";
import {
  across,
  amber,
  ash,
  bone,
  cement,
  Frame,
  iron,
  jade,
  melt,
  model,
  ochre,
  ore,
  rust,
  sea,
  sides,
  slate,
  type Yard,
} from "./yard.ts";

const piers = [-127, 39, 247];
const doors = [-107, 214];
export function race(add: Build) {
  for (const s of sides) {
    for (const u of piers) {
      add([u, 235, 73 + s * 72], [41, 22, 35], sea);
      add([u, 25, 73 + s * 55], [6, 42, 6], sea);
      add([u, 44, 73 + s * 57], [47, 8, 11], slate);
      add([u, 103, 73 + s * 59], [47, 12, 11], ore);
    }
    add([60, 44, 73 + s * 66], [346, 7, 13], slate);
    add([73, 112, 73 + s * 65], [348, 11, 27], sea);
  }
  add([65, 198, 73], [271, 13, 92], ash);
  for (const u of doors) {
    add([u, 147, 73], [28, 58, 135], slate);
    add([u, 175, 73], [15, 35, 152], sea);
  }
  for (let i = 0; i < 7; i++) add([-77 + i * 45, 134, 73], [9, 19, 131], ore);
}

function carriage() {
  const f = new Frame();
  f.block([0, 124, 77], [44.67, 127.6, 30.8], cement);
  for (const side of sides) {
    const x = side * 15;
    f.block([x, 95, 62], [6.26, 197, 8], jade);
    f.block([x, 112, 58], [4.3, 169, 4.32], rust);
    f.block([x, 139, 55.84], [1.86, 43, 1.61], ochre);
    f.drum([x, 27, 57.1], 2.46, 42, ore, 2.46, 8);
    f.block([x, 148, 59], [9.4, 23, 8], ash);
    f.beam([x, 94, 61], [x, 126, 39], 4.73, 7.83, ore);
    f.beam([x, 85, 61], [x, 128, 36], 2.72, 2.21, jade);
    f.block([side * 21, 127, 75], [5.82, 97, 17], iron);
    f.block([side * 24, 135, 75], [3.24, 69.42, 9.87], ochre);
    f.block([side * 24, 39, 71], [6, 73, 12.21], sea);
    f.block([side * 24, 51, 71], [7, 5.6, 16.21], rust);
    f.block([side * 21, 215, 73], [11.11, 46.23, 23], bone);
  }
  f.block([0, 31, 60], [35, 28, 9.78], sea);
  f.block([0, 47, 57], [49.45, 4.1, 15.75], ochre);
  f.block([0, 103, 58], [49.26, 9.51, 15.4], iron);
  f.block([0, 109.12, 58], [51.74, 4.64, 17.25], jade);
  f.block([0, 100, 49.91], [27, 0.97, 1.57], amber);
  f.block([0, 196, 68], [43, 17.7, 42], sea);
  f.block([0, 205, 73], [51, 7, 47], ochre);
  f.block([0, 215, 73], [52, 11, 46.17], ash);
  f.block([0, 237, 72], [47, 12, 37], rust);
  f.block([0, 244, 72], [45, 5, 39], sea);
  f.drum([0, 242, 72], 11.71, 48, ash, 11.71, 16, across);
  for (const s of sides) {
    f.drum([s * 23.82, 242, 72], 13.2, 4, ore, 13.2, 18, across);
    f.drum([s * 26, 242, 72], 9.23, 4.53, iron, 9.23, 16, across);
    f.drum([s * 28.2, 242, 72], 6.82, 2.13, ochre, 6.82, 13, across);
  }
  f.block([0, 28, 57], [7.11, 54, 8.84], sea);
  for (let i = 0; i < 10; i++) {
    f.block([i % 2 ? 0.91 : 0, 7 + i * 4.42, 51.9], [i % 2 ? 3.78 : 6, 0.99, 0.67], bone);
  }
  return f.finish();
}

function skirt() {
  const f = new Frame();
  f.block([12, 149, 0], [7, 47, 127], jade);
  f.block([14, 177, 0], [9, 14, 131], ore);
  f.block([17, 171, 0], [7, 3.71, 137], ochre);
  f.block([0, 122, 0], [34, 11, 128], sea);
  f.block([0, 117, 0], [26, 5, 124], iron);
  for (let i = 0; i < 12; i++) {
    const z = -60 + i * 10;
    f.beam([17, i % 2 ? 127 : 149, z], [17, i % 2 ? 149 : 127, z + 10], 3.12, 2.43, rust);
    f.block([16, 151, z], [6.5, 39, 2.72], ash);
    f.block([19, 124, z + 4.72], [4.83, 3.63, 8.9], i % 2 ? ochre : iron);
    f.block([0, 115, z + 4.8], [23, 6, 4.65], slate);
  }
  f.block([16, 151, 0], [9, 4.13, 123], bone);
  for (const s of sides) {
    f.block([16, 181, s * 51], [19, 8.73, 26], cement);
    f.block([21, 175, s * 51], [12, 4, 21], iron);
    f.block([27, 175, s * 51], [0.98, 1.42, 15], amber);
    f.beam([5, 118, s * 41], [5, 91, s * 69], 9.1, 6.21, ore);
  }
  return f.finish();
}
function vault(f: Frame) {
  for (const d of sides) {
    f.block([64, 137, 73 + d * 43], [301, 6.26, 18], sea);
    f.block([63, 135, 73 + d * 28], [311, 3.26, 5.67], iron);
    f.drum([65, 134, 73 + d * 34], 3.74, 302.6, ash, 3.74, 10, across);
    f.drum([65, 139, 73 + d * 7.36], 2.96, 308, jade, 2.96, 10, across);
    for (let i = 0; i < 7; i++) {
      const x = -77 + i * 45;
      f.block([x, 125, 73 + d * 32], [14, 3.23, 65], sea);
      f.beam([x, 126, 73 + d * 37], [x, 91, 73 + d * 69], 6, 6, ash);
      f.block([x, 133, 73 + d * 32], [10, 3.82, 66], rust);
      f.block([x, 122.83, 73 + d * 33], [4.7, 2.34, 9.22], ochre);
      f.block([x, 123, 73 + d * 14], [3.2, 1.35, 16.2], amber);
    }
  }
}
function inside(f: Frame) {
  for (const d of sides) {
    const z = 73 + d * 68;
    f.block([62, 75, z], [356, 43, 7], iron);
    f.block([64, 39, z - d * 2], [362, 7, 12], sea);
    f.block([64, 97, z - d * 3], [373, 5.42, 8.2], jade);
    for (let i = 0; i < 30; i++) {
      const x = -105 + i * 11.36;
      f.block([x, 72, z - d * 4], [8.92, 29.4, 2.17], i % 3 ? ore : slate);
      f.block([x, 71, z - d * 6], [3, 21, 2.2], ash);
      f.block([x, 74, z - d * 7.1], [1.21, 8, 1.12], rust);
      f.block([x, 49, z - d * 6], [2.32, 7, 2.32], cement);
    }
    f.block([63, 52, z - d * 6], [356, 1.37, 2.41], ochre);
    f.block([63, 53.61, z - d * 6], [356, 0.91, 1.93], ash);
  }
}

function cradle(f: Frame) {
  f.block([65, 204, 73], [276, 3.84, 98], iron);
  for (const d of sides) {
    const v = 73 + d * 48;
    f.block([65, 204, v], [278, 7.61, 6.92], jade);
    f.block([65, 210, v], [279, 4.17, 3.19], ochre);
    f.block([65, 198, v + d * 9], [284, 8.77, 13.95], slate);
    f.block([65, 204, v + d * 9], [285, 5.23, 12.5], sea);
    for (let j = 0; j < 22; j++) {
      const x = -64 + j * 12;
      f.block([x, 207, v], [3.77, 11.35, 9.1], ash);
      f.block([x, 206, 73 + d * 21], [9.46, 2.83, 38], j % 4 ? slate : rust);
      f.drum([x, 204, v + d * 8], 4.31, 11.85, ore, 4.31, 9);
    }
  }
}
function trafficLights(yard: Yard) {
  const f = new Frame();
  f.block([0, 0, 0], [20, 5, 2.31], iron);
  for (const x of [-7, 7]) f.block([x, -1.2, 4.91], [2.7, 3.2, 9], ash);
  const glass = new Frame();
  for (const i of [-1, 0, 1]) glass.block([i * 6, 0, 0], [4.21, 2.15, 2.76], melt);
  const markers = [];
  for (const x of [-103, -43, 13, 77, 138, 202, 245]) {
    for (const d of sides) {
      markers.push(model(x, 48, 73 + d * 53, d === 1 ? 0 : Math.PI));
      yard.lamp([x, 54, 73 + d * 43], ice, 86, x * 0.023);
    }
  }
  for (const x of [-77, 13, 103, 193])
    for (const d of sides) yard.lamp([x, 110, 73 + d * 27], warm, 105);
  yard.add(f.finish(), markers).castShadow = false;
  const row = yard.add(glass.finish(), markers, 2107);
  row.castShadow = false;
  yard.animate((time, active, _craft, darkness) => {
    for (const [i, item] of row.instances.entries()) {
      const t = Math.floor(i * 0.5) * 1.45;
      item.emissive =
        0.37 + 5.32 * (darkness * 0.18 + active * (0.43 + 0.33 * Math.sin(time * 3 + t)));
    }
    row.revision++;
  });
}
export function sluice(yard: Yard) {
  const columns = piers.flatMap((u) => sides.map((s) => model(u, 0, 73, s < 0 ? Math.PI : 0)));
  yard.add(carriage(), columns);
  yard.add(skirt(), [model(doors[0], 0, 73, Math.PI), model(doors[1], 0, 73)]);
  const f = new Frame();
  cradle(f);
  trafficLights(yard);
  vault(f);
  inside(f);
  yard.add(f.finish());
}
