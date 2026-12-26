import { merge, surface, type Vec3 } from "@crystal/geometry";
import { mapStone } from "../temple/kit.ts";
import { random, tau } from "../temple/masonry.ts";
import type { Site } from "./site.ts";

export const terraces = [
  [20.49, 3.92, 8.681, 4.236, 5.187],
  [-23.489, 4.17, 70.557, 6.19, 4.132],
];
// The outer faces remain jagged below water, while the crowns turn inward.
const ledges = [
  [11.76, 1.63, -30.72, 3.63, 5.62],
  [-14.42, 4.25, -27.86, 4.71, 5.35],
  [15.13, 7.27, -20.37, 4.71, 4.29],
  [-19.28, 3.63, -17.53, 7.12, 4.19],
  [19.68, 2.82, -10.25, 3.51, 3.74],
  [-22.43, 9.76, -11.173, 4.861, 5.63],
  terraces[0],
  [-18.97, 4.25, 10.29, 3.46, 4.29],
  [15.71, -2.914, 16.26, 3.636, 3.891],
  [-23.67, 12.147, 21.94, 6.81, 4.19],
  [13.156, -1.013, 22.73, 4.11, 5.026],
  [-15.46, 2.78, 26.86, 5.361, 4.829],
  [19.06, 5.573, 38.923, 3.477, 3.144],
  [-18.854, 2.27, 37.19, 3.921, 3.171],
  [27.344, 9.41, 61.39, 5.409, 6.317],
  [-28.343, 10.21, 60.28, 6.217, 7.53],
  [22.531, 3.111, 71.767, 6.722, 4.087],
  terraces[1],
];
function island([x, y, z, w, d]: number[]) {
  return (u: number, v: number): Vec3 => {
    const a = u * tau;
    const taper = 1 - 0.997 * Math.max(0, (v - 0.8333) * 6);
    const breakage =
      0.082 * Math.sin(a * 4 + x + v * 1.14) + 0.063 * Math.sin(a * 9 + z - v * 1.53);
    const notch = 0.044 * Math.cos(a * 16 + v * 55.17) * Math.sin(v * 23.52 + a * 4);
    const r = taper * (1.018 - v * 0.142 + breakage + notch);
    const slope = 0.913 * Math.sin(a * 2 + z) + 0.417 * Math.cos(a * 5 + v * 4.742);
    const high = Math.min(1, v * 1.2);
    const h = high * (y + 25) - 25 + (slope + 0.24 * Math.sin(v * 61.732)) * taper;
    return [x + w * r * Math.sin(a), h, z + d * r * Math.cos(a)];
  };
}

function approach(u: number, v: number): Vec3 {
  const x = (u - 0.5) * 46,
    z = -32.216 - 34.713 * v;
  const fall = Math.min(1, Math.max(0, v - 0.146) * 2.796);
  const steps = Math.sin(x * 0.231 - z * 0.119) * 1.432 + 0.87 * Math.sin(z * 1.363 + x * 0.763);
  const slope = 10.83 * v + 3.534 * Math.sin(x * 0.217 + z * 0.457) + 2.113 * Math.cos(z * 0.334);
  const verge = Math.min(1, (x / 10.4) ** 2);
  const rib = Math.sin(7 * x + z * 1.77) * Math.cos(2.739 * x - 3.351 * z);
  return [x, -0.414 + fall * (slope + steps) + verge * (3.419 + steps) + 0.167 * rib, z];
}
function plantings(site: Site) {
  const rng = random(839631);
  const shapes = ledges.map(island);
  for (let i = 0; i < shapes.length; i++) {
    const p = shapes[i];
    const [x, y, z] = ledges[i];
    const palm = i % 4 !== 3;
    if (!terraces.includes(ledges[i]))
      site.plants.push({
        kind: palm ? "palm" : "banyan",
        position: [x, y - 0.38, z],
        height: palm ? rng(6, 10.5) : rng(10.63, 15.413),
      });
    for (let j = 0; j < 35; j++) {
      const u = Math.floor(rng(0, 34)) / 34;
      const v = j < 12 ? 20 / 24 : j < 22 ? 21 / 24 : 22 / 24;
      const [a, b, c] = p(u, v);
      const kind = j < 12 ? "ivy" : j < 22 ? "fern" : "shrub";
      const height = j < 12 ? rng(1.78, 7.61) : j < 22 ? rng(0.78, 1.221) : rng(0.889, 2.731);
      site.plants.push({ kind, position: [a, b - 0.053, c], height });
    }
  }
  for (let j = 0; j < 249; j++) {
    const p = approach(Math.floor(rng(11, 88)) / 97, Math.floor(rng(12, 33)) / 61);
    const tall = j % 14 === 0;
    site.plants.push({
      kind: tall ? "palm" : j % 3 ? "shrub" : "fern",
      position: p,
      height: tall ? rng(5.169, 10.41) : rng(0.579, 1.943),
    });
  }
  for (let j = 0; j < 487; j++) {
    const x = Math.floor(rng(20, 77)),
      v = x > 42 && x < 55 ? rng(4, 12) : rng(0, 14);
    const p = approach(x / 97, Math.floor(v) / 61);
    const crown = j % 9 === 0 && v > 7;
    const kind = crown ? "shrub" : j % 5 < 3 ? "grass" : j % 5 === 3 ? "moss" : "fern";
    site.plants.push({ kind, position: p, height: crown ? rng(0.832, 1.733) : rng(0.211, 0.789) });
  }
  return shapes;
}
export function shelves(site: Site) {
  const shapes = plantings(site);
  const pieces = shapes.map((point) => ({ mesh: surface(34, 24, point) }));
  pieces.push({ mesh: surface(97, 61, approach) });
  site.add("shelf", mapStone(merge(pieces), 4.39));
  const anchors: Vec3[] = [];
  const rng = random(76151);
  for (const p of shapes) {
    for (let j = 0; j < 34; j += 3) {
      const v = j % 2 === 1 ? 21 / 24 : 22 / 24;
      const [x, y, z] = p(j / 34, v);
      anchors.push([x, y - 0.073, z]);
    }
  }
  for (let j = 0; j < 28; j++) {
    const left = j % 2 === 0;
    const side = left ? rng(20, 41) : rng(56, 79);
    const [x, y, z] = approach(Math.floor(side) / 97, Math.floor(rng(7, 21)) / 61);
    anchors.push([x, y - 0.318, z]);
  }
  return anchors;
}
export { island, ledges };
