import { box, surface, transform, type Vec3 } from "@crystal/geometry";
import {
  amber,
  ceramic,
  concrete,
  Frame,
  iron,
  orange,
  origin,
  type Row,
  ramp,
  type Site,
  steel,
  sun,
  tau,
  type Update,
} from "./frame.ts";

export const receiver: Vec3 = [684, 505, -9100];
const height = 16.8;
const parked = 0.071;
export const spacing = 56;
export const belts = [
  [835, 9],
  [1430, 11],
  [2110, 11],
] as const;

// This transit has a fixed azimuth. Derive the attitude from the shaft
// columns even when parked, so seeking back reproduces the same float32 pose.
function aim(m: Float32Array, tilt: number) {
  const a = parked + tilt,
    c = Math.cos(a),
    s = Math.sin(a);
  m[4] = -m[2] * s;
  m[5] = c;
  m[6] = m[0] * s;
  m[8] = -m[2] * c;
  m[9] = -s;
  m[10] = m[0] * c;
}
function focus(x: number, y: number, z: number, delay: number) {
  // The panel normal bisects the two outward rays to the sun and receiver.
  const u = receiver[0] - x,
    v = receiver[1] - y,
    w = receiver[2] - z;
  const length = Math.hypot(u, v, w),
    d = Math.hypot(...sun);
  const nx = u / length + sun[0] / d,
    ny = v / length + sun[1] / d,
    nz = w / length + sun[2] / d;
  const angle = Math.atan2(nx, nz);
  const model = transform([x, y, z], [0, angle, 0]);
  aim(model, 0);
  return { model, delay, tilt: Math.atan2(Math.hypot(nx, nz), ny) - parked };
}
function layout({ heightAt }: Site) {
  const heads: ReturnType<typeof focus>[] = [],
    feet: Float32Array[] = [];
  for (const [zone, [start, lines]] of belts.entries()) {
    for (let j = 0; j < lines; j++) {
      const r = start + j * spacing;
      for (let sector = 0; sector < 12; sector++) {
        // Leave service roads, two transformer yards and a clearing for the northern approach.
        if (zone === 0 && (sector === 6 || sector === 10) && r < 966) continue;
        if (zone === 2 && sector === 3 && r > 2480) continue;
        const clear = 44.5 / r,
          count = Math.floor(((tau / 12 - 2 * clear) * r) / 57);
        for (let i = 0; i < count; i++) {
          const a =
            (sector * tau) / 12 +
            clear +
            ((tau / 12 - 2 * clear) * (i + (j % 2 ? 0.56 : 0.44))) / count;
          const x = origin[0] + r * Math.sin(a),
            z = origin[2] + r * Math.cos(a);
          const y = heightAt(x, z);
          const delay = (0.593 * (r - 820)) / 1860 + 0.109 * (0.5 - 0.5 * Math.cos(a * 3));
          heads.push(focus(x, y + height, z, delay));
          feet.push(transform([x, y, z]));
        }
      }
    }
  }
  return { heads, feet };
}

function drive() {
  const f = new Frame();
  f.drum([0, 0.6, 0], 5.84, 1.9, concrete, 5.08, 8);
  f.drum([0, 2.2, 0], 2.73, 1.7, iron, 2.13, 8);
  f.drum([0, 13.8, 0], 1.84, 2.31, orange, 1.74, 8);
  f.block([0, 15.25, 0], [4.13, 2.58, 3.72], steel);
  f.block([3.7, 2.76, 0], [1.46, 2.92, 2.2], ceramic);
  f.block([4.47, 3.55, 0], [0.14, 0.24, 1.23], amber);
  return f.finish();
}
function chassis() {
  const f = new Frame();
  for (const z of [-10, 0, 10]) {
    f.block([0, 0.7, z], [43.9, 0.73, 0.48], iron);
    f.block([0, -0.67, z], [43, 0.62, 0.57], steel);
  }
  for (let i = -3; i <= 3; i++) {
    f.block([i * 6.62, -0.65, 0], [0.47, 0.69, 23.6], iron);
    for (const sign of [-1, 1])
      f.beam([i * 6.62, -0.71, sign * 10], [0, -1.84, sign * 2], 0.27, 0.38, steel);
  }
  f.block([0, -1.26, 0], [25.64, 1.94, 2.36], orange);
  f.block([0, -1.731, 0], [6.1, 2.431, 3.417], iron);
  return f.finish();
}

function details(site: Site, panels: Row, bases: Row) {
  const racks = site.add(chassis(), []),
    mounts = site.add(drive(), []);
  mounts.castShadow = racks.castShadow = false;
  let x = Infinity,
    y = Infinity,
    z = Infinity;
  return (eye: Vec3, moved: boolean) => {
    const a = Math.round(eye[0] / 22) * 22,
      b = Math.round(eye[1] / 22) * 22,
      c = Math.round(eye[2] / 22) * 22;
    if (a !== x || b !== y || c !== z) {
      x = a;
      y = b;
      z = c;
      let count = 0,
        changed = false;
      for (let j = 0; j < panels.instances.length; j++) {
        const panel = panels.instances[j],
          m = panel.model;
        const dx = x - m[12],
          dy = y - m[13],
          dz = z - m[14];
        if (dx * dx + dy * dy + dz * dz > 469 ** 2) continue;
        if (racks.instances[count] !== panel) changed = true;
        racks.instances[count] = panel;
        mounts.instances[count++] = bases.instances[j];
      }
      if (changed || count !== racks.instances.length) {
        racks.instances.length = mounts.instances.length = count;
        mounts.revision++;
        moved = true;
      }
    }
    if (moved && racks.instances.length) racks.revision++;
  };
}

export function field(site: Site): Update {
  const { heads, feet } = layout(site);
  const support = surface(
    4,
    1,
    (u, v) => {
      const a = tau * u,
        r = 1.87 - 0.77 * v;
      return [r * Math.cos(a), v * height - 0.57, -r * Math.sin(a)];
    },
    steel,
  );
  const bases = site.add(support, feet);
  const panels = site.add(
    box([44, 0.86, 24], (_, __, p) => (p[1] > 0 ? [0.47, 0.643, 0.76] : [0.172, 0.23, 0.267, 0.5])),
    heads.map((h) => h.model),
    1401,
  );
  const select = details(site, panels, bases);
  let last = 0;
  return (eye, _, active) => {
    const moved = last !== active;
    if (moved) {
      for (const { model: m, delay, tilt } of heads) {
        const step = ramp(active, delay, delay + 0.296);
        if (step === ramp(last, delay, delay + 0.296)) continue;
        aim(m, tilt * step);
      }
      panels.revision++;
      last = active;
    }
    select(eye, moved);
  };
}
