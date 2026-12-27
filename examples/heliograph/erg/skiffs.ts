import type { Vec3 } from "@crystal/geometry";
import { sphere, transform } from "@crystal/geometry";
import { ramp, tau } from "../solar/frame.ts";
import { catamaran } from "./catamaran.ts";
import { puff, settle } from "./sand.ts";
import { course } from "./stride.ts";
import { inRange, mount, sides, world, type Yard } from "./yard.ts";

function sailPosition(i: number, time: number) {
  if (i < 3) {
    const a = -2.114 + (time * tau) / 124 - i * 0.157;
    const r = [746, 812, 709][i];
    return { x: r * Math.sin(a), z: 24 + r * Math.cos(a) };
  }
  const { x, z, yaw } = course(time);
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const u = -(i === 3 ? 151 : 223) - 22 * Math.sin(time * 0.054 + i);
  const v = (i === 3 ? -71 : 91) + 26 * Math.cos(time * 0.047 + i);
  return { x: x + c * u + s * v, z: z - s * u + c * v };
}

export function skiffTrack(i: number, time: number) {
  const { x, z } = sailPosition(i, time);
  const a = sailPosition(i, time - 0.074);
  const b = sailPosition(i, time + 0.074);
  return { x, z, yaw: Math.atan2(b.x - a.x, b.z - a.z) };
}

function outriggers(
  site: Yard,
  skis: Float32Array[],
  hull: Float32Array,
  course: ReturnType<typeof skiffTrack>,
) {
  const { x, z, yaw } = course;
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  let height = 0,
    slope = 0,
    bank = 0;
  for (const [i, side] of sides.entries()) {
    const u = x + side * 8.13 * c,
      v = z - side * 8.13 * s;
    const center = site.ground(u, v);
    const a = site.ground(u - 8 * s, v - 8 * c),
      b = site.ground(u + 8 * s, v + 8 * c);
    const pitch = Math.atan((a - b) / 16);
    const y = Math.max(center + 0.12, (a + b) * 0.5 + 0.023);
    height += y * 0.5;
    slope += pitch * 0.5;
    bank += side * y;
    skis[i].set(transform(world(u, y, v), [pitch, yaw, 0]));
  }
  hull.set(transform(world(x, height + 5.172, z), [slope, yaw, Math.atan(bank / 16.26)]));
}

const skiffRange = 3680;
const packs = [
  [0, 3],
  [3, 5],
] as const;
function wakes(site: Yard, hulls: Float32Array[]) {
  const wake = hulls.flatMap(() => Array.from({ length: 9 }, puff));
  const spray = sphere(1, 11, 7);
  for (const [first, last] of packs)
    site.add(spray, wake.slice(9 * first, 9 * last), {
      anchor: hulls[first],
      motion: "wake",
      variant: 1956,
      transparent: true,
      range: 1760,
    });
  return (eye: Vec3, index: number, time: number) => {
    const m = hulls[index];
    const distance = Math.hypot(m[12] - eye[0], m[13] - eye[1], m[14] - eye[2]);
    const scale = 1 - ramp(distance, 840, 1460);
    for (let j = 0; j < 9; j++) {
      const p = wake[9 * index + j];
      if (!scale) {
        p.parameter = 0;
        continue;
      }
      const rate = index < 3 ? 2.53 : 4.49;
      const age = j / 9 + time / rate + index * 0.047;
      const t = age - Math.floor(age);
      const trace = skiffTrack(index, time - t * rate);
      const u = (j % 2 === 0 ? 1 : -1) * (7.93 + 3.14 * t);
      const x = trace.x + u * Math.cos(trace.yaw) - 14 * Math.sin(trace.yaw) + 8 * t;
      const z = trace.z - u * Math.sin(trace.yaw) - 14 * Math.cos(trace.yaw) + 4 * t;
      const opacity = scale * ramp(t, 0, 0.106) * (1 - ramp(t, 0.154, 1));
      const size = 7.35 + 18.514 * t;
      settle(p, x, site.ground(x, z) + 1.31 + 8 * t, z, size, 4.16 + 9.66 * t, size, opacity);
    }
  };
}
export function skiffs(site: Yard) {
  const parts = catamaran();
  const hulls = Array.from({ length: 5 }, () => mount());
  const models = hulls.map((h) => h.model);
  const skis = hulls.map(() => sides.map(() => mount().model));
  for (const [first, last] of packs) {
    const group = models.slice(first, last);
    const anchor = group[0];
    const opts = { variant: 1954, range: skiffRange, anchor, shadowRange: 731 };
    site.add(
      parts.ski,
      skis
        .slice(first, last)
        .flat()
        .map((model) => ({ model })),
      { ...opts, motion: "ski" },
    );
    site.add(parts.deck, hulls.slice(first, last), { ...opts, motion: "skiff" });
    site.add(
      parts.lines,
      group.map((model) => ({ model })),
      { ...opts, motion: "poles" },
    );
    site.add(
      parts.canvas,
      group.map((model, i) => ({
        model,
        tint:
          (i + first) % 2 === 0 ? ([0.082, 0.584, 0.697] as const) : ([1, 0.481, 0.027] as const),
      })),
      { ...opts, variant: 1955, motion: "sprit" },
    );
    site.add(
      parts.trim,
      group.map((model) => ({ model })),
      { anchor, range: 780, variant: 1954, motion: "outrigger" },
    );
  }
  const wake = wakes(site, models);
  return (eye: Vec3, time: number) => {
    for (const [first, last] of packs) {
      const lead = skiffTrack(first, time);
      if (!inRange(eye, models[first], lead, skiffRange)) continue;
      for (let i = first; i < last; i++) {
        outriggers(site, skis[i], models[i], i === first ? lead : skiffTrack(i, time));
        wake(eye, i, time);
      }
    }
  };
}
