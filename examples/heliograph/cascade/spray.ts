import { randomStream } from "@crystal/core";
import { transform, transformPoint, type Vec3 } from "@crystal/geometry";
import type { Instance } from "@crystal/renderer";
import type { Sheet } from "../wake/sheet.ts";
import { type Cliff, jetTime, point, sitePose } from "./falls.ts";

function fade(t: number) {
  const v = Math.max(0, Math.min(1, t));
  return v * v * (3 - 2 * v);
}

// The local Z axis follows the projected velocity, with an orthogonal
// fallback when looking directly along the stream.
function orient(m: Float32Array, eye: Vec3, p: Vec3, speed: Vec3, width: number, length: number) {
  const dx = eye[0] - p[0],
    dy = eye[1] - p[1],
    dz = eye[2] - p[2];
  const d = Math.hypot(dx, dy, dz);
  if (d < 0.24 || d >= 840) return 0;
  const a = dx / d,
    b = dy / d,
    c = dz / d;
  let x = b * speed[2] - c * speed[1],
    y = c * speed[0] - a * speed[2],
    z = a * speed[1] - b * speed[0];
  if (x * x + y * y + z * z < 1e-8) {
    x = Math.abs(b) < 0.8 ? -c : 0;
    y = Math.abs(b) < 0.8 ? 0 : c;
    z = Math.abs(b) < 0.8 ? a : -b;
  }
  const r = 1 / Math.hypot(x, y, z);
  x *= r;
  y *= r;
  z *= r;
  m[0] = width * x;
  m[1] = width * y;
  m[2] = width * z;
  m[4] = a;
  m[5] = b;
  m[6] = c;
  m[8] = length * (y * c - z * b);
  m[9] = length * (z * a - x * c);
  m[10] = length * (x * b - y * a);
  m[12] = p[0];
  m[13] = p[1];
  m[14] = p[2];
  return fade((d - width * 0.49) / Math.max(0.62, width * 0.59)) * fade((840 - d) / 390);
}

export function spindrift(site: Cliff) {
  const draws: Instance[] = [];
  const random = randomStream(271);
  const root = sitePose(site);
  const drops = site.jets.flatMap((jet, index) => {
    const n = Math.ceil(18 + jet.width * 3.3);
    const dt = jetTime(jet);
    return Array.from({ length: n }, (_, i) => {
      const instance: Instance = {
        model: transform(),
        motionId: `cascade/${site.id}/fall/${index}/${i}`,
        tint: [random(), random(), random()],
      };
      return {
        instance,
        jet,
        dt,
        start: (i + random()) / n,
        period: dt * (0.7 + 0.36 * random()),
        spread: random(),
        size: 1.12 + random(),
        pull: (random() - 0.56) * 9,
      };
    });
  });
  return (eye: Vec3, time: number) => {
    draws.length = 0;
    for (const { instance, jet, dt, start, period, spread, size, pull } of drops) {
      const elapsed = time / period + start;
      const f = elapsed - Math.floor(elapsed);
      const v = 0.121 + 0.879 * f;
      const [x, y, z] = point(jet, spread, v);
      const p = transformPoint(root, [x, y, z + pull * v - 0.58]);
      const forward = jet.pool - jet.lip + pull;
      const speed: Vec3 = [
        root[0] * jet.skew + root[8] * forward,
        -9.81 * dt * dt * v,
        root[2] * jet.skew + root[10] * forward,
      ];
      const extent = (0.79 + 4.08 * v) * size;
      const scale = orient(instance.model, eye, p, speed, extent, extent * 2.28);
      const weight = fade(f / 0.22) * fade((1 - f) / 0.034) * scale;
      if (weight < 0.005) continue;
      instance.roughness = weight;
      instance.metallic = f;
      draws.push(instance);
    }
    return draws;
  };
}

export function backwash(site: Cliff) {
  const draws: Instance[] = [];
  const random = randomStream(491);
  const root = sitePose(site);
  const sprays = site.jets.flatMap((jet, index) => {
    const n = Math.ceil(19 + jet.width * 0.84);
    const cloud = Math.ceil(n * 0.32);
    const level = Math.sqrt(jet.height / 328);
    return Array.from({ length: n }, (_, i) => {
      const vapor = i < cloud;
      const instance: Instance = {
        model: transform(),
        motionId: `cascade/${site.id}/pool/${index}/${i}`,
        tint: [random(), random(), random()],
        emissive: vapor ? 2 : 1,
      };
      const speed = level * (vapor ? 1 + random() * 2.1 : 3.14 + random() * 4.8);
      const angle = random() * Math.PI * 2;
      const x = speed * Math.cos(angle) + (vapor ? 0.66 : 0);
      const z = speed * (Math.sin(angle) - 0.26);
      const [a, , b] = point(jet, 0.15 + 0.7 * random(), 1);
      const origin = transformPoint(root, [a, 0, b]);
      const period = vapor ? 5.83 + 4.16 * random() : 1 + 1.43 * random();
      const loft = vapor ? level * (1.45 + 1.36 * random()) : 4.905 * period;
      const radius = level * (vapor ? 7.36 + 4.96 * random() : 1.41 + 1.9 * random());
      const start = (i + random()) / (vapor ? cloud : n - cloud);
      return {
        instance,
        vapor,
        origin,
        start,
        period,
        loft,
        radius,
        x: root[0] * x + root[8] * z,
        z: root[2] * x + root[10] * z,
      };
    });
  });
  return (eye: Vec3, time: number) => {
    draws.length = 0;
    for (const { instance, vapor, origin, start, period, loft, radius, x, z } of sprays) {
      const elapsed = start + time / period;
      const phase = elapsed - Math.floor(elapsed);
      const t = phase * period;
      const y = vapor ? 0.45 + t * loft : t * (loft - 4.905 * t);
      const p: Vec3 = [origin[0] + x * t, y, origin[2] + z * t];
      const speed: Vec3 = vapor ? [x * 0.32, -loft, z * 0.32] : [x, loft - 9.81 * t, z];
      const extent = radius * (0.655 + 0.773 * phase);
      const fading = orient(instance.model, eye, p, speed, extent, extent * (vapor ? 0.967 : 1.92));
      const weight =
        fading * fade(phase / (vapor ? 0.29 : 0.16)) * fade((1 - phase) / (vapor ? 0.76 : 0.43));
      if (weight < 0.023) continue;
      instance.roughness = weight;
      instance.metallic = phase;
      draws.push(instance);
    }
    return draws;
  };
}

// Group the translucent quads into one fixed-capacity, ordered draw.
export function packSpray(sheet: Sheet, rows: readonly Instance[]) {
  for (const { model: m, roughness, emissive, tint, metallic } of rows) {
    sheet.card(
      [m[12], m[13], m[14]],
      [m[0] * 0.5, m[1] * 0.5, m[2] * 0.5],
      [-m[8] * 0.5, -m[9] * 0.5, -m[10] * 0.5],
      roughness ?? 0,
      emissive ?? 0,
      tint?.[0],
      metallic,
    );
  }
}
