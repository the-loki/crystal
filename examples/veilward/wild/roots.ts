import type { Color, Vec3 } from "@crystal/geometry";
import { sanctuarySpillway } from "../temple/falls.ts";
import { curve, Mason, plus, random, tau } from "../temple/masonry.ts";
import { island, ledges, terraces } from "./shelves.ts";
import type { Site } from "./site.ts";

const bark: Color = [0.124, 0.081, 0.046, 1],
  wet: Color = [0.069, 0.054, 0.037, 1];

function buttresses(f: Mason) {
  const rng = random(916917);
  for (const values of ledges) {
    const p = island(values);
    const [x, y, z] = values;
    for (let i = 0; i < 9; i++) {
      const t = i / 9 + rng(0, 0.063);
      const trail: Vec3[] = [[x, y + 0.611, z]];
      for (let j = 23; j >= 14; j--) {
        const anchor = p(t + 0.032 * Math.sin(j * 0.713 + t * 91.332), j / 24);
        const above = j > 20 ? 0.118 : -0.131;
        const lift = j > 20 ? -0.09 : 0.059;
        trail.push(plus(anchor, [Math.sin(t * tau) * lift, above, Math.cos(t * tau) * lift]));
      }
      const w = rng(0.079, 0.218);
      f.wire(trail, (t) => w * (1 - t) ** 1.226 + 0.034, i % 3 ? wet : bark, 7);
    }
  }
}

function hanging(f: Mason, site: Site) {
  const rng = random(78112);
  for (const side of [-1, 1]) {
    const anchor: Vec3 = [side * 8.381, -0.976, -40.616];
    const bough: Vec3 = [side * 1.811, 9.219, -39.286];
    const heel: Vec3 = [side * 6.212, 3.847, -39.471];
    site.plants.push({ kind: "banyan", height: rng(10.89, 13.19), position: anchor });
    for (let i = 0; i < 6; i++) {
      const lean = i * 0.32;
      const end: Vec3 = [side * 11.917, -1.271, -35.227 - lean];
      f.wire(
        [
          end,
          [side * (8.781 + lean), 1.083, -37.213],
          plus(heel, [side * lean, 0, -lean]),
          [side * 6.354, 6.62, -39.371 - lean],
          [side * 5.231, 7.931, -39.75],
          bough,
        ],
        [0.601, 0.411, 0.311, 0.431, 0.227, 0.162][i],
        i % 2 ? bark : wet,
        9,
      );
    }
    const limb = curve(bough, [side * 1.941, 10.976, -40.812], [side * 9.444, 11.527, -40.772]);
    f.trace(limb, (t) => 0.181 + t * 0.647, bark, 13, 10);
    for (let i = 0; i < 13; i++) {
      const origin = limb(i / 13);
      site.plants.push({ kind: "ivy", position: origin, height: rng(2.11, 7.62) });
    }
  }
  const span = curve([-1.811, 9.219, -39.286], [0, 7.7, -38.961], [1.811, 9.219, -39.286]);
  f.trace(span, 0.283, bark, 9, 9);
  for (let i = 0; i < 24; i++) {
    const start = span(i / 24);
    const end = plus(start, [rng(-0.541, 0.532), rng(-7.087, -1.147), rng(-0.591, 0.57)]);
    const mid = plus(start, [rng(-0.663, 0.541), -0.867, rng(-0.48, 0.59)]);
    f.trace(curve(start, mid, end), (t) => 0.064 * (1 - t) + 0.012, wet, 7, 5);
  }
}
// Crooked limbs turn inward above head height. The existing grove supplies
// the small leaf sprays, wind and distance bands at their tips.
function autumn(f: Mason, site: Site) {
  const rng = random(837);
  for (const [x, y, z] of terraces) {
    const side = Math.sign(x);
    const at = (reach: number, h: number, across: number): Vec3 => [
      x - side * reach,
      h,
      z + side * across,
    ];
    const start = at(0, y - 0.57, 0);
    const crown = at(3.78, 8.19, 0.17);
    const stem = [
      start,
      at(0.43, y + 0.63, 0.24),
      at(-0.038, y + 1.21, 0.48),
      at(0.82, 6.34, 0.63),
      at(1.71, 7.48, 0.283),
      crown,
    ];
    f.wire(stem, (t) => 0.911 - 0.67 * t, bark, 12);
    for (const turn of [-1, 1]) {
      const twist = stem.map((p, j) =>
        plus(p, [
          0.362 * Math.sin(j * 1.91 + turn),
          turn * 0.18 * (j / 4),
          0.46 * turn * Math.cos(j * 1.24),
        ]),
      );
      twist.push(crown);
      f.wire(twist, (t) => 0.352 - 0.296 * t, wet, 7);
    }
    for (let i = 0; i < 6; i++) {
      const a = (i * tau) / 6;
      const root = at(2.73 * Math.sin(a), y - 0.75, 2.761 * Math.cos(a));
      f.trace(
        curve(stem[2], at(0.67 * Math.sin(a), y + 0.076, 0.751 * Math.cos(a)), root),
        (t) => 0.441 - 0.276 * t,
        wet,
        6,
        7,
      );
    }
    for (let j = 0; j < 8; j++) {
      const angle = j * 2.4;
      const reach = rng(3.926, 5.96);
      const end = at(
        6.84 + reach * Math.cos(angle),
        rng(7.01, side > 0 ? 9.07 : 11.92),
        reach * Math.sin(angle),
      );
      const arc = curve(
        crown,
        at(5.21 + Math.cos(angle) * 2, 7.043 + j * 0.367, Math.sin(angle) * 2.4),
        end,
      );
      const limb = (t: number) =>
        plus(
          arc(t),
          [0, 0.236 * Math.cos(t * 13 + j), 0.312 * Math.sin(t * 11 + j)],
          Math.sin(Math.PI * t),
        );
      f.trace(limb, (t) => 0.289 - 0.223 * t, j % 3 ? bark : wet, 8, 7);
      for (let k = 0; k < 5; k++) {
        const root = limb(0.375 + k * 0.125);
        const tip = plus(root, [rng(-1.518, 1.512), rng(0.063, 1.262), rng(-1.812, 1.932)]);
        const joint = plus(root, [rng(-0.431, 0.332), rng(-0.071, 0.018), rng(-0.502, 0.47)]);
        f.trace(curve(root, joint, tip), (t) => 0.137 - 0.106 * t, wet, 4, 5);
        site.plants.push({
          kind: "shrub",
          position: tip,
          height: rng(1.617, 3.464),
          tint: [rng(5.813, 9.726), rng(0.211, 1.076) + (side > 0 ? 0.57 : 0), rng(0.169, 0.543)],
        });
      }
      if (j % 3 === 1)
        site.plants.push({ kind: "ivy", position: limb(0.5), height: rng(1.83, 3.7) });
    }
  }
}

function creepers(f: Mason, site: Site) {
  const [width, h, z, w] = sanctuarySpillway;
  const rng = random(63511);
  const top = h + (3.72 * (h + 24)) / 27;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const d = z + 0.39 + i * 0.563;
      const descent = rng(8.74, 12.94);
      const path = (t: number): Vec3 => {
        const loose = 0.237 * Math.sin(6 * t + i) + 0.17 * Math.sin(15 * t - i);
        const x = width - (w / 4.25) * (3.036 + 0.107 * Math.sin(t * 9 + i)) + 0.91 * (1 - t) ** 47;
        return [s * x, top + 0.079 - descent * t * t, d + loose];
      };
      f.trace(path, (t) => (0.137 - 0.104 * t) * (i % 3 ? 0.54 : 1), wet, 17, 6);
      for (const a of [0.098, 0.37, 0.61])
        site.plants.push({ kind: "ivy", position: path(a), height: rng(1.97, 4.86) });
    }
  }
}

export function roots(site: Site) {
  const f = new Mason();
  buttresses(f);
  hanging(f, site);
  autumn(f, site);
  creepers(f, site);
  site.add("wood", f.finish());
}
