import { type MeshPart, merge, surface, transform, transformPoint } from "@crystal/geometry";
import type { HeightAt } from "../flight/terrain.ts";
import { type Cliff, type Site, sitePose } from "./falls.ts";
import type { Plant } from "./flora.ts";
import { type Stone, stoneField } from "./ledge.ts";
import { foreshore, shoreWash } from "./shore.ts";

const reaches = {
  palisade: [
    [-11021, 7888, 1.54, 223],
    [-10816, 7904, 1.41, 248],
    [-10632, 7912, 1.99, 223],
    [-10518, 7985, 2.37, 194],
    [-10520, 7930, -0.99, 92],
    [-10711, 7850, -1.39, 34],
    [-11012, 7848, -1.4, 111],
  ],
  fork: [
    [-6640, 5423, 1.43, 174],
    [-6456, 5395, 1.53, 165],
    [-6256, 5390, 1.72, 89],
    [-6232, 5325, -1.59, 160],
    [-6424, 5240, -0.66, 141],
  ],
};
const profile = [
  -1.12, -0.21, 0.468, 0.837, 1, 0.795, 0.156, 0.083, 0.384, 0.729, 0.81, 0.36, -1.4,
];
const altitude = [0, 0.09, 0.19, 0.31, 0.48, 0.54, 0.56, 0.65, 0.781, 0.837, 0.956, 0.983, 1];

function shelves(origin: Cliff, reach: number[], heightAt: HeightAt): MeshPart[] {
  const [x, z, bank, limit] = reach;
  const c = Math.cos(bank),
    s = Math.sin(bank);
  const model = transform([x - origin.x, 0, z - origin.z], [0, Math.PI * 0.5 - bank, 0]);
  function bed(a: number, d: number) {
    return heightAt(x + a * s + d * c, z - a * c + d * s);
  }
  function depth(a: number, y: number) {
    let lo = -18,
      hi = 140;
    for (let k = 0; k < 11; k++) {
      const d = (lo + hi) / 2;
      if (bed(a, d) < y) lo = d;
      else hi = d;
    }
    return hi;
  }
  const tiers = [
    [-0.967, 10.24],
    [12.3, 16.2],
    [37, 22],
    [76, 26],
    [152, 29],
  ];
  return tiers
    .filter(([base, height]) => base + height < limit)
    .map(([base, height], layer) => {
      const center = 31 * Math.cos(x * 0.1 + layer * 4.3),
        span = 108 + 25 * Math.sin(0.471 * z + layer);
      const length = layer ? span : 145;
      const offset = layer ? center : 0;
      const mesh = surface(
        layer ? 36 : 52,
        12,
        (u, v) => {
          const a = length * (0.5 - u) + offset;
          const i = Math.round(v * 12);
          const bend = Math.cos(a * 0.091 + layer) + 0.31 * Math.sin(0.236 * a + bank);
          const scar = Math.sin(a * 0.41 + z * 0.043) + 0.3 * Math.sin(a * 0.967);
          const y = base + height * (altitude[i] + 0.086 * bend + 0.041 * scar);
          const terminal = Math.max(0, 1 - 8 * Math.min(u, 1 - u));
          const shelf = profile[i] * (1.45 + 0.352 * bend + 0.23 * scar);
          const stain = Math.cos(0.177 * a + bank) + 0.45 * Math.sin(a * 0.48 + layer);
          const gap = Math.min(1, Math.max(0, 1.63 * (-0.59 - stain)));
          const out = shelf - 3.18 * terminal - 2.1 * gap;
          const d = layer ? depth(a, y) - out : Math.max(depth(a, y) - out, depth(a, -2.12));
          return [a, y, d];
        },
        (u, v) => {
          const tone =
            0.25 + 0.1 * v + 0.052 * Math.sin(u * 23 + layer) + 0.055 * Math.cos(v * 7.76);
          return [tone, tone, tone, 0.73 + 0.18 * v];
        },
      );
      return { mesh, model };
    });
}

export function riverBends(site: Cliff, heightAt: HeightAt) {
  const list = site.id === "fork" ? reaches.fork : reaches.palisade;
  return {
    mesh: merge(list.flatMap((section) => shelves(site, section, heightAt))),
    model: transform([site.x, 0, site.z]),
  };
}

function scatter(
  site: Site,
  shore: ReturnType<typeof foreshore>,
  heightAt: HeightAt,
  plants: Plant[],
) {
  const { random, put, stones, bed } = stoneField(site, heightAt);
  const model = sitePose(site);
  for (let i = 9; i < shore.steps - 9; i++) {
    const [x] = shore.point(i, 6);
    const season = site.x + x * 0.123;
    const density = 0.27 + 0.19 * Math.sin(season * 0.71) + 0.17 * Math.sin(season * 3.17);
    for (let k = 0; k < 4; k++) {
      if (random() > density) continue;
      const row = 3 + Math.floor(11 * random());
      const [a, y, z] = shore.point(i, row);
      if (y < 0.019) continue;
      const position = transformPoint(model, [a + (random() - 0.5) * 0.37, y - 0.068, z]);
      const kind = row < 9 ? 0 : random() < 0.163 ? 3 : 1;
      plants.push({
        kind,
        position,
        size: 0.65 + 1.01 * random(),
        yaw: random() * 6.28,
        phase: random() * 6.28,
      });
    }
    const apron = 0.53 + 0.31 * Math.cos(season) + 0.52 * Math.sin(season * 0.421);
    if (random() > apron * 0.82) continue;
    const row = 2 + Math.floor(random() * 10);
    const [a, y, z] = shore.point(i, row);
    const level = bed(a, z);
    if (level < -9.8 || level > 2.1) continue;
    const w = (1.46 + 3.8 * apron) * (0.18 + 0.83 * random() ** 2);
    const h = w * (0.26 + 0.37 * random());
    const top = y + h * (0.12 + 0.74 * random());
    const d = w * (0.52 + 0.34 * random());
    if (top > 0.07) put(a, top, z, w, h, d, 0.56 + 0.44 * random(), (random() - 0.5) * 1.29);
  }
  return stones;
}

export function wetlands(site: Cliff, heightAt: HeightAt) {
  const list = site.id === "fork" ? reaches.fork : reaches.palisade;
  const stones: Stone[] = [],
    plants: Plant[] = [];
  const parts: MeshPart[] = [],
    foam: MeshPart[] = [];
  for (const [x, z, bank] of list) {
    if (x === site.x && z === site.z) continue;
    const section = { id: site.id, x, z, bank };
    const shore = foreshore(section, heightAt, 126, 148);
    stones.push(...scatter(section, shore, heightAt, plants));
    const model = sitePose({ ...section, x: x - site.x, z: z - site.z });
    parts.push({ model, mesh: shore.mesh });
    foam.push({ model, mesh: shoreWash(shore) });
  }
  return { stones, plants, foam, mesh: merge(parts), model: transform([site.x, 0, site.z]) };
}

// Small rockfalls flare outward at the foot of steep walls. Cap the lower
// edge against the measured isobath to keep the middle of the gorge clear.
export function landslides(site: Cliff, heightAt: HeightAt) {
  const list = site.id === "fork" ? reaches.fork : reaches.palisade;
  const fans: Stone[] = [];
  for (const [x, z, bank] of list) {
    const { put, stones, random, bed } = stoneField({ id: site.id, x, z, bank }, heightAt);
    const spring = x === site.x && z === site.z;
    for (const side of [-1, 1]) {
      const focus = side * (spring ? 36 + 21 * random() : 13 + 41 * random());
      const size = 7.2 + 8.31 * random();
      for (let k = 0; k < 9; k++) {
        const w = k === 0 ? size : (0.14 + 0.61 * random() ** 2) * size;
        const a = focus + (k ? (random() - 0.5) * size * 2.18 : 0);
        if (spring && Math.abs(a) < 30) continue;
        const inset = k ? 0.26 - 3.28 * random() : 0.91;
        let lo = -38,
          hi = 45;
        for (let i = 0; i < 12; i++) {
          const mid = (lo + hi) / 2;
          if (bed(a, mid) < 0) lo = mid;
          else hi = mid;
        }
        const depth = hi + inset;
        const floor = bed(a, depth);
        if (floor < -9.6 || floor > 8) continue;
        const top = k
          ? 0.61 + w * (0.093 + 0.28 * random())
          : Math.max(floor + 0.51, w * (0.515 + 0.385 * random()));
        const tall = Math.max(2.1, top * 1.37);
        const across = w * (0.51 + 0.34 * random());
        put(a, top, depth, w, tall, across, 0.47 + 0.42 * random(), (random() - 0.5) * 1.68);
      }
    }
    fans.push(...stones);
  }
  return fans;
}
