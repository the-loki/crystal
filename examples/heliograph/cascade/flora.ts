import { randomStream } from "@crystal/core";
import { type MeshData, transform, transformPoint, type Vec3 } from "@crystal/geometry";
import type { Instance } from "@crystal/renderer";
import { type Cliff, sitePose } from "./falls.ts";
import type { Stone } from "./ledge.ts";
import type { foreshore } from "./shore.ts";

export { plants } from "./botany.ts";

export interface Plant {
  position: Vec3;
  kind: number;
  size: number;
  yaw: number;
  phase: number;
}

export function garden(
  site: Cliff,
  bank: ReturnType<typeof foreshore>,
  stones: Stone[],
  face: MeshData,
) {
  const m = sitePose(site);
  const random = randomStream(59);
  const roots: Plant[] = [];
  const slope = 1.5 * Math.PI - site.bank;
  function add(kind: number, position: Vec3, size: number, yaw = random() * 6.28) {
    roots.push({ kind, position, size, yaw, phase: random() * 6.28 });
  }
  for (let j = 0; j < bank.steps; j++) {
    const [x] = bank.point(j, 3);
    if (site.jets.some((jet) => Math.abs(jet.x - x) < jet.width * 0.48 + 1.9)) continue;
    const density = 0.56 + 0.28 * Math.sin(x * 0.18) + 0.19 * Math.cos(x * 0.515);
    for (let k = 0; k < 4; k++) {
      if (random() > density) continue;
      const row = 4 + Math.floor(random() * 10);
      const [ax, y, z] = bank.point(j, row);
      if (y < 0.057) continue;
      const kind = row < 8 ? 0 : random() < 0.12 ? 3 : 1;
      const position = transformPoint(m, [ax + random() * 0.28, y - 0.096, z]);
      add(kind, position, (0.46 + 0.614 * random()) * (kind === 3 ? 0.669 : 1));
    }
  }
  for (const stone of stones) {
    const {
      center: [x, y, z],
      size: [w, h, d],
    } = stone;
    if (w < 2.4 || y < 4) continue;
    for (let k = 0; k < 8; k++) {
      const rx = (random() - 0.5) * 0.54 * w,
        rz = (random() - 0.5) * 0.53 * d;
      const c = Math.cos(stone.yaw),
        s = Math.sin(stone.yaw);
      const pt: Vec3 = [x + c * rx + s * rz, y + h * 0.36, z + c * rz - s * rx];
      add(random() < 0.22 ? 3 : 1, pt, 0.81 + random() * 1.24);
    }
  }
  const vertices = face.vertices;
  for (let i = 0; i < vertices.length; i += 12) {
    const u = vertices[i + 6],
      v = vertices[i + 7],
      x = vertices[i],
      y = vertices[i + 1],
      z = vertices[i + 2];
    if (u < 0.057 || u > 0.94 || v < 0.04 || vertices[i + 4] < 0.201) continue;
    const pool =
      0.37 * Math.cos(x * 0.22) +
      0.346 * Math.cos(y * 0.171 + x * 0.15) +
      0.26 * Math.sin(0.235 * y);
    if (pool < 0.306 || random() > 0.176) continue;
    for (let k = 0; k < 5; k++) {
      add(
        2,
        transformPoint(m, [x + (random() - 0.5) * 1.47, y - 0.23 * k, z - 0.196]),
        1.2 + random() * 1.43,
        slope + (random() - 0.5) * 1.93,
      );
    }
  }
  return roots;
}

export function stand(roots: Plant[], id: string) {
  const pieces = roots.map(({ position, size, yaw, phase }, i) => {
    const tint = 0.76 + 0.24 * Math.sin(phase) ** 2;
    const item: Instance = {
      model: transform(position),
      motionId: `cascade/${id}/root/${i}`,
      tint: [tint * 0.96, tint * 1.04, tint],
    };
    return { item, size, phase, position, c: Math.cos(yaw), s: Math.sin(yaw) };
  });
  const near: Instance[] = [],
    far: Instance[] = [];
  const rows = [near, far];
  return (eye: Vec3, time: number, craft?: Vec3) => {
    near.length = far.length = 0;
    for (const {
      item,
      position: [x, y, z],
      phase,
      c,
      s,
      size,
    } of pieces) {
      const d = Math.hypot(x - eye[0], y - eye[1], z - eye[2]);
      const range = 188 + 119 * size;
      if (d >= range) continue;
      const h = size * Math.min(1.0, (1 - d / range) * 3.6);
      const gust =
        0.034 * Math.sin(time * 1.67 + x * 0.39) + 0.027 * Math.cos(phase + time * 2.14 - z * 0.14);
      const m = item.model;
      m[0] = h * c;
      m[2] = -h * s;
      m[4] = h * (gust + 0.039);
      m[5] = h;
      m[6] = h * (0.31 * gust - 0.026);
      m[8] = h * s;
      m[10] = h * c;
      if (craft) {
        const dx = x - craft[0],
          dz = z - craft[2];
        const distance = Math.hypot(dx, y - craft[1], dz);
        if (distance < 24) {
          const flatten = 0.68 * (1 - distance / 24) ** 2;
          m[4] += (h * flatten * dx) / Math.max(2, distance);
          m[6] += (h * flatten * dz) / Math.max(2, distance);
          m[5] *= 1 - 0.52 * flatten;
        }
      }
      (d < 15 + 22 * size ? near : far).push(item);
    }
    return rows;
  };
}
