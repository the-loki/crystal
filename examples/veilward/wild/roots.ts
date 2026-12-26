import type { Color, Vec3 } from "@crystal/geometry";
import { curve, Mason, plus, random, tau } from "../temple/masonry.ts";
import { island, ledges } from "./shelves.ts";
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
export function roots(site: Site) {
  const f = new Mason();
  buttresses(f);
  hanging(f, site);
  site.add("wood", f.finish());
}
