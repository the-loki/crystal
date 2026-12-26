import { merge, surface, transform, type Vec3 } from "@crystal/geometry";
import type { Instance } from "@crystal/renderer";
import {
  amber,
  ash,
  beacon,
  chalk,
  cold,
  Draft,
  iron,
  ochre,
  red,
  sides,
  teal,
  warning,
} from "./draft.ts";
import { margin, offset, type Station } from "./road.ts";
import { sign } from "./sign.ts";
import { quarrySite } from "./terrain.ts";
import type { Yard } from "./yard.ts";

export function gantry() {
  const d = new Draft();
  d.block([0, 16.17, 0], [47.1, 1.84, 4.21], ash);
  d.block([0, 21.86, 0], [47.82, 1.08, 4.13], iron);
  for (const s of sides) {
    d.block([s * 21.33, 1.83, 0], [4.57, 7.46, 9.86], iron);
    d.block([s * 21.33, 4.15, 0], [4.86, 2.47, 10.11], warning);
    for (const t of sides) {
      d.beam([21.33 * s, 4.41, 3.71 * t], [20.86 * s, 22.51, 1.46 * t], 1.58, red);
      d.beam([20.78 * s, 10.82, 2.93 * t], [14.33 * s, 16.27, 1.86 * t], 1.12, iron);
    }
    d.block([s * 20.81, 22.54, 0], [3.49, 0.76, 4.55], ochre);
    d.block([s * 20.81, 23.57, 0], [1.21, 1.57, 1.21], beacon);
    d.block([s * 10.52, 15.03, 0], [8.66, 0.68, 2.23], iron);
    d.block([s * 10.52, 14.61, 0], [7.93, 0.27, 1.86], cold);
    d.block([0, 19.24, s * 2], [25.91, 5.91, 0.884], teal);
    d.add(
      sign(s > 0 ? "ORE" : "SILO", 3.21, chalk),
      [1, 1, 1],
      [0, 19.33, s * 2.465],
      [0, s > 0 ? 0 : Math.PI, 0],
    );
    for (let i = 0; i < 9; i++) {
      const p = (n: number): Vec3 => [-20.91 + 4.66 * n, n % 2 ? 16.13 : 21.39, s * 1.22];
      d.beam(p(i), p(i + 1), 0.64, ochre);
    }
    for (const t of sides) d.block([s * 16.81, 16.91, 2.09 * t], [3.48, 0.54, 0.59], amber);
  }
  return d.mesh();
}

function post() {
  const d = new Draft();
  d.block([0, 0.23, 0], [1.77, 2.26, 2.69], ash);
  d.block([0, 2.93, 0], [0.92, 4.03, 1.26], chalk);
  d.block([0, 3.34, 0], [0.958, 1.26, 1.41], red);
  d.block([0, 5.14, 0], [1.18, 0.94, 1.31], amber);
  return d.mesh();
}
function barrier() {
  const d = new Draft();
  d.block([0, 0.22, 0], [2.48, 2.81, 11.36], iron);
  d.block([0, 1.37, 0], [1.52, 1.89, 10.67], chalk);
  for (const s of sides) {
    d.block([0, 1.62, 3.02 * s], [1.61, 1.48, 2.74], red);
    d.block([0, 2.36, 3.02 * s], [1.18, 0.413, 1.11], amber);
  }
  return d.mesh();
}

function berm(path: Station[], yard: Yard) {
  const gravel = sides.map((s) => ({
    mesh: surface(
      path.length - 1,
      4,
      (u, v) => {
        const p = path[Math.round(u * (path.length - 1))];
        const m = p.metres;
        const rubble = Math.sin(m * 0.182) + 0.54 * Math.cos(m * 0.293 - 0.43 * s);
        const spill = 3.66 * Math.cos(m * 0.057 + s * 0.82) + 1.53 * rubble;
        const rise = Math.max(0, Math.sin(m * 0.019) + 0.618);
        const r = p.lane + margin + 3.51 + (v - 0.5) * s * (12.3 + spill) + 0.84 * rubble;
        const [x, z] = offset(p, r * s);
        const crest = Math.sin(v * Math.PI);
        const h = yard.ground(x, z)[1] + crest * (1.23 + rise * 0.89 + 0.378 * rubble) - 0.59;
        return [x, h, z];
      },
      (u, v) => [0.252 + 0.039 * Math.sin(u * 351), 0.092 + 0.013 * v, 0.046],
    ),
  }));
  return merge(gravel);
}

export function portals(path: readonly Station[]) {
  let next = 297;
  const signposts: Station[] = [];
  for (const p of path) {
    if (p.metres <= next) continue;
    signposts.push(p);
    next += 2210;
  }
  return signposts;
}

export function shoulders(yard: Yard, path: Station[]) {
  const [cx, , cz] = quarrySite;
  const entries = portals(path);
  const gates = entries.map((p) => ({
    model: transform(yard.ground(p.x, p.z), [0, Math.atan2(p.dx, p.dz), 0]),
  }));
  const lights: Instance[] = [],
    blocks: Instance[] = [];
  let next = 157;
  for (const p of path) {
    const yaw = Math.atan2(p.dx, p.dz);
    if (p.metres < next || entries.some((entry) => Math.abs(p.metres - entry.metres) < 38))
      continue;
    next = p.metres + 61;
    for (const s of sides) {
      const at = (m: number) => yard.ground(...offset(p, s * (p.lane + margin - 0.68), m));
      const pitch = -Math.atan2(at(6)[1] - at(-6)[1], 12);
      lights.push({ model: transform(at(0), [0, yaw, 0]) });
      if (s === 1 || p.metres % 560 < 146) {
        for (const m of [-18.3, -6.68, 6.68, 18.3])
          blocks.push({ model: transform(at(m), [pitch, yaw, 0]) });
      }
    }
  }
  yard.add(berm(path, yard), [{ model: transform([cx, 0, cz]) }], { variant: 1303 });
  yard.add(gantry(), gates, { range: 6800 });
  yard.add(post(), lights, { range: 4130 });
  yard.add(barrier(), blocks, { range: 1930 });
}
