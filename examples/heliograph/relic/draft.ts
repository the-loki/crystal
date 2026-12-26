import { type Color, lathe, transform, type Vec3 } from "@crystal/geometry";
import { point, rim, type Stack, stacks } from "./quench.ts";
import {
  amber,
  ash,
  bone,
  cement,
  Frame,
  iron,
  jade,
  ochre,
  ore,
  rust,
  sea,
  slate,
  tau,
  world,
  type Yard,
  yaw,
} from "./yard.ts";

function collar(f: Frame, p: Stack, y: number, r: number, w: number, h: number, color: Color) {
  const profile = [
    [r - w, -h * 0.5],
    [r, -h * 0.5],
    [r + 0.2, h * 0.5],
    [r - w, h * 0.5],
    [r - w, -h * 0.5],
  ] as const;
  f.add(lathe(profile, 48, color), [p.x, y, p.z]);
}

function plinth(f: Frame, p: Stack) {
  const r = p.r;
  collar(f, p, p.deck + p.gap + 2, r + 4, 10, 7, ore);
  collar(f, p, p.deck + p.gap + 6, r + 4.7, 8, 2.2, ochre);
  collar(f, p, p.deck - 11, r * 1.116, 8, 8.1, rust);
  collar(f, p, p.deck - 17, r * 1.108, 11, 3.28, sea);
  collar(f, p, p.deck - 42, r * 1.072, 9, 4.6, ash);
  collar(f, p, p.deck - 95, r * 1.101, 10, 6.1, slate);
  collar(f, p, p.deck - 99, r * 1.092, 10, 3.1, jade);
  collar(f, p, p.deck + 9, r * 0.812, 7, 16.3, iron);
  collar(f, p, p.deck + 17, r * 0.816, 14, 1.94, ochre);
  collar(f, p, p.deck + 19, r * 0.829, 6, 4, jade);
  f.drum([p.x, p.deck + 2, p.z], 0.744 * r, 3, iron, 0.743 * r);
  for (let j = 0; j < 22; j++) {
    const a = (tau * j) / 22,
      c = Math.cos(a),
      s = Math.sin(a);
    const at = (d: number, y: number): Vec3 => [p.x + c * d, p.deck + y, p.z + s * d];
    const turn: Vec3 = [0, -a, 0];
    f.block(at(r * 1.048, -115), [11, 208, 8], cement, 0, turn);
    f.block(at(r * 1.074, -31), [7.81, 26, 13], bone, 0, turn);
    f.block(at(r * 1.086, -76), [5.91, 51, 5.7], j % 4 ? jade : rust, 0, turn);
    f.block(at(r * 1.108, -26), [2.31, 3.43, 7.46], iron, 0, turn);
    f.block(at(r * 1.121, -26), [0.91, 1.38, 3.1], amber, 0, turn);
    f.beam(at(r * 0.809, 14), at(r * 1.02, 0), 6, 5, ash);
  }
}
function rails(f: Frame, p: Stack) {
  const arches = 28;
  for (let i = 0; i < arches; i++) {
    const a = (i * tau) / arches,
      b = ((i + 1) * tau) / arches;
    if (Math.min(rim(p, a), rim(p, b)) < 0.97) continue;
    for (const t of [0.975, 0.99]) {
      const radius = t > 0.98 ? 4.37 : 1.76;
      f.beam(
        point(p, a, t, radius),
        point(p, b, t, radius),
        t > 0.98 ? 6.1 : 4.31,
        t > 0.98 ? 4.18 : 7.2,
        t > 0.98 ? sea : ore,
      );
    }
    const top = point(p, a, 1, 3);
    f.block(top, [6.4, 8.9, 3.12], ash, 0, [0, -a, 0]);
    if (i % 4 === 0) f.block([top[0], top[1] + 4.1, top[2]], [3.1, 1.83, 2.17], amber);
  }
  for (let i = 0; i < 11; i++) {
    const a = ((i + 0.5) * tau) / 11;
    const end = Math.min(1, rim(p, a));
    const n = Math.ceil(end * 11);
    for (let j = 0; j < n; j++) {
      const t = (end * j) / n,
        t2 = (end * (j + 1)) / n;
      f.beam(point(p, a, t, 0.71), point(p, a, t2, 0.71), 2.1, 2.36, i % 4 ? slate : ore);
    }
  }
}

function rupture(f: Frame, p: Stack) {
  for (let i = 78; i < 119; i++) {
    const a = (i * tau) / 112,
      b = ((i + 1) * tau) / 112;
    const u = rim(p, a),
      v = rim(p, b);
    const inner = point(p, a, u, -1.87),
      end = point(p, b, v, -1.87);
    f.beam(inner, end, 4.27, 2.68, slate);
    if (i % 3 === 1)
      f.beam(point(p, b, v * 0.912, -0.77), point(p, b + 0.036, v * 0.867, 3.27), 4.81, 1.12, ore);
    if (u > 0.98) continue;
    for (let j = 0; j < 4; j++) {
      const k = (j + 0.3) / 4,
        l = u + (v - u) * k;
      const t = a + (b - a) * k;
      const run = 0.009 + 0.027 * (1 + Math.sin(12.37 * i + j * 3.74));
      f.beam(
        point(p, t, l, -1.45),
        point(p, t + 0.013 * j, l + run, -3),
        0.43,
        0.52,
        j === 1 ? iron : ore,
      );
    }
    if (i % 2 === 0)
      f.beam(point(p, a, u, -1.17), point(p, a - 0.044, u + 0.018, 2.46), 2.12, 1.13, bone);
  }
}

function impeller() {
  const f = new Frame();
  f.drum([0, 0, 0], 17, 8, ore, 22, 24);
  f.drum([0, 5, 0], 23, 5, jade, 16, 24);
  f.drum([0, 8, 0], 15, 3, ochre, 14, 24);
  f.drum([0, 10, 0], 9, 2, iron, 8.6, 24);
  const blade = new Frame();
  blade.block([44, 0, 1], [56, 2.6, 14], ash, 0, [0.23, 0, 0]);
  blade.block([63, 0.5, 3], [16, 3, 14.5], rust, 0, [0.23, 0, 0]);
  blade.block([65, 0.8, 3], [5, 3.44, 14.77], ochre, 0, [0.23, 0, 0]);
  blade.block([40, 2, 3.2], [41, 1.94, 2.71], iron);
  blade.drum([21, 3, 1], 2.6, 5, cement, 1.69, 6);
  const flat = blade.finish();
  for (let i = 0; i < 11; i++) f.add(flat, [0, 0, 0], [0, (i * tau) / 11, 0]);
  const data = f.finish();
  for (let i = 0; i < data.vertices.length; i += 12) {
    data.vertices[i + 6] = data.vertices[i] + data.vertices[i + 1] * 0.33;
    data.vertices[i + 7] = data.vertices[i + 2] + data.vertices[i + 1] * 0.58;
  }
  return data;
}

function bearing(p: Stack, angle: number) {
  return transform(world(p.x, p.deck + 11, p.z), [0, yaw + angle, 0], p.r * 0.0097);
}
export function draft(yard: Yard) {
  const f = new Frame();
  for (const p of stacks) {
    plinth(f, p);
    rails(f, p);
    if (p.breach) rupture(f, p);
  }
  yard.add(f.finish());
  const impellers = yard.add(
    impeller(),
    stacks.map((p) => bearing(p, 0)),
    2106,
  );
  impellers.castShadow = false;
  yard.animate((time, active) => {
    impellers.instances[0].model = bearing(
      stacks[0],
      time * 0.238 + Math.sin(time * 0.934) * active * 0.117,
    );
    impellers.revision++;
  });
}
