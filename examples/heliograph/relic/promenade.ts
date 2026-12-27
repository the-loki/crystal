import type { Collider, HeightAt } from "../flight/terrain.ts";
import type { Build } from "./lift.ts";
import {
  ash,
  bone,
  cement,
  chalk,
  Frame,
  iron,
  jade,
  ochre,
  ore,
  rust,
  sea,
  sides,
  slate,
  world,
  type Yard,
  yaw,
} from "./yard.ts";

const piers = [618, 664, 710, 756, 802, 848, 894] as const;
const flights = [
  [530, 288, 618, 252],
  [894, 252, 948, 225],
] as const;

function ground(heightAt: HeightAt, x: number) {
  let lo = Infinity;
  for (const u of [x - 11, x, x + 11])
    for (const z of [-188, -173, -156]) {
      const [a, , b] = world(u, 0, z);
      lo = Math.min(lo, heightAt(a, b));
    }
  return Math.floor(lo) - 8;
}

export function portico(heightAt: HeightAt, add: Build) {
  // A street at the old freight elevator level with stairs down to the wharf.
  add([756, 247, -175], [282, 10, 25], bone);
  add([510, 283, -193], [44, 10, 62], cement);
  add([973, 220, -182], [54, 10, 39], cement);
  for (const x of piers) {
    const lo = ground(heightAt, x);
    add([x, lo + 17, -173], [18, 41, 31], slate);
    add([x, (lo + 244) * 0.5, -175], [10, 244 - lo, 22], cement);
  }
  for (const [x, y, z, w] of [
    [510, 279, -184, 31],
    [572, 267, -175, 15],
    [921, 234, -175, 17],
    [973, 219, -180, 29],
  ]) {
    const lo = ground(heightAt, x);
    add([x, (lo + y) * 0.5, z], [w, y - lo, 24], slate);
  }
  for (const [x, y, z, w, d] of [
    [654, 241, -203, 55, 37],
    [804, 252.24, -207, 168, 46],
    [949, 225.24, -209, 42, 21],
  ]) {
    add([x, y - 4, z], [w, 8, d], cement);
  }
}

export function stairHulls(hulls: Collider[]) {
  for (const [x, y, a, b] of flights) {
    const n = Math.ceil((y - b) / 2);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      // End the slope at the landing, not the height of the next rail.
      const top = i === n - 1 ? b : y + (b - y) * t;
      hulls.push({
        center: world(x + (a - x) * t, top - 3.81, -175),
        size: [(a - x) / n + 0.12, 7.62, 24],
        yaw,
      });
    }
  }
  for (let i = 0; i < 4; i++) {
    hulls.push({ center: world(639, 240 + i * 2.75, -209.75 + i * 6.5), size: [11, 6, 6.7], yaw });
  }
  for (const x of piers) {
    hulls.push({ center: world(x, 233, -175), size: [16, 19, 24], yaw });
    hulls.push({ center: world(x, 240, -175), size: [32, 8, 24], yaw });
  }
}

function arches(f: Frame, heightAt: HeightAt) {
  for (const x of piers) {
    const lo = ground(heightAt, x);
    f.hull(
      [
        [lo - 14, x, -173, 11.3, 16.88],
        [lo + 29, x, -173, 10.12, 15.21],
        [lo + 40, x, -174, 6.92, 12.13],
      ],
      slate,
      0.211,
    );
    f.block([x, lo + 39, -174], [14.57, 2.89, 25.34], ore);
    f.block([x, lo + 41, -174], [15.67, 2.31, 26.77], cement);
    f.block([x, 219, -175], [14, 3, 24], bone);
    f.block([x, 222, -175], [15, 2.1, 25], rust);
    f.block([x, (lo + 221) * 0.5, -163.6], [4.93, 221 - lo, 3.46], bone);
    f.block([x, 243, -175], [9, 11, 28], cement);
    f.block([x, 248, -161], [5, 4, 3], ore);
    f.hull(
      [
        [220, x, -175, 5.47, 11.3],
        [228, x, -175, 6.8, 11.3],
        [235, x, -175, 10.1, 11.3],
        [240, x, -175, 15.49, 11.3],
        [243, x, -175, 22.94, 11.3],
      ],
      bone,
      0.05,
    );
    for (let i = 0; i < 3; i++) {
      const y = 192 - i * 23;
      f.block([x, y, -174.72], [11.07, 1.06, 23.98], ash);
    }
    if (x === 894) continue;
    // A narrower arch of dressed blocks stands proud of the rough infill.
    for (let i = 0; i < 15; i++) {
      const a = ((i + 0.5) * Math.PI) / 15;
      const u = x + 23 + 17 * Math.cos(a),
        y = 221.5 + 18.75 * Math.sin(a);
      const key = i === 7;
      f.block(
        [u, y, i % 2 ? -163.39 : -163.53],
        [key ? 5.02 : 3.81, key ? 7.74 : 4.64, key ? 4.41 : 3.31],
        key ? rust : i % 3 === 0 ? chalk : cement,
        0,
        [0, 0, a - Math.PI / 2],
      );
    }
  }
  for (const x of [572, 921, 973]) {
    const y = x === 572 ? 269 : x === 921 ? 232 : 217;
    const w = x === 973 ? 29 : 17;
    for (const s of sides) f.beam([x, y - 26, -175], [x + s * w, y - 4 - s * 5, -175], 15, 5, bone);
    for (let i = 0; i < 4; i++) {
      f.block([x, y - 19 * i - 7, -174], [w + 3, 2.2, 27], i % 2 ? ore : cement);
    }
  }
}

export function stairways(f: Frame) {
  for (const [x, y, a, b] of flights) f.beam([x, y - 4, -175], [a, b - 4, -175], 24, 7.3, cement);
}

function spur(f: Frame) {
  f.beam([639, 239, -213], [639, 250, -186], 11, 3.56, cement);
  for (let i = 0; i < 34; i++) {
    f.block([639, 240.49 + 0.324 * i, -212.72 + 0.79 * i], [10.64, 1.16, 0.86], slate);
  }
  for (const x of [633.61, 644.39]) {
    f.beam([x, 241.3, -213], [x, 252.3, -186], 0.9, 2.81, bone);
    f.beam([x, 242.73, -213], [x, 253.73, -186], 1.07, 0.51, jade);
  }
  for (const [x, w] of [
    [624.4, 18.32],
    [680.72, 72.41],
  ]) {
    f.block([x, 252.71, -187.08], [w, 1.86, 1.17], bone);
    f.block([x, 253.62, -187.08], [w + 0.17, 0.33, 1.24], rust);
  }
}

function steps(f: Frame) {
  for (const [x, y, a, b] of flights) {
    const n = Math.ceil((y - b) / 0.36);
    const w = (a - x) / n;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      f.block(
        [x + (a - x) * t, y + (b - y) * t - 0.54, -172],
        [w, 1.07, 14.86],
        i % 9 === 0 ? bone : slate,
      );
    }
    for (const z of [-186, -181, -163]) {
      f.beam([x, y + 0.56, z], [a, b + 0.56, z], 1.73, 3.6, bone);
      f.beam([x, y + 2.15, z], [a, b + 2.15, z], 1.84, 0.68, rust);
    }
    for (const z of [-184.6, -182.34]) f.beam([x, y, z], [a, b, z], 0.67, 1.9, iron);
    f.beam([x, y - 4.8, -162.83], [a, b - 4.8, -162.83], 1.06, 2.41, jade);
    for (let i = 0; i < 24; i++) {
      const t = i / 24;
      f.block([x + t * (a - x), y + t * (b - y) + 1, -172], [0.31, 2.38, 0.38], ash);
    }
    f.beam([x, y + 2.21, -172], [a, b + 2.21, -172], 0.46, 0.36, rust);
  }
}

export function promenade(yard: Yard) {
  const f = new Frame();
  arches(f, yard.heightAt);
  steps(f);
  spur(f);
  for (const [x, y, w] of [
    [510, 288, 43.6],
    [756, 252, 279.77],
    [973, 225, 53],
  ]) {
    f.block([x, y - 4, -162.12], [w, 3.1, 1.72], sea);
    f.block([x, y - 1, -162.14], [w, 2.01, 1.69], ore);
    f.block([x, y + 1.76, -163.19], [w, 0.43, 0.61], jade);
    f.block([x, y + 0.52, -163.35], [w + 0.26, 1.25, 0.89], cement);
    const count = Math.ceil(w / 7);
    for (let j = 0; j <= count; j++) {
      const u = x - w * 0.5 + (j * w) / count;
      f.block([u, y + 0.91, -163.27], [0.49, 2.24, 0.79], ash);
      if (j % 2 === 0) f.block([u, y - 4.31, -161.66], [3.82, 0.69, 1.26], ochre);
    }
  }
  yard.add(f.finish());
}
