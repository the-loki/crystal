import { randomStream } from "@crystal/core";
import { type MeshData, surface, transformPoint, type Vec3 } from "@crystal/geometry";
import type { HeightAt } from "../flight/terrain.ts";
import { type Cliff, type Site, sitePose } from "./falls.ts";

export interface Stone {
  center: Vec3;
  size: Vec3;
  yaw: number;
  wet: number;
  oxide: number;
  shape: number;
}

const profiles = [
  [0, 0.737, 0.967, 0.96, 0.852, 1, 0.921, 0.86, 0.558, 0],
  [0, 0.49, 0.741, 0.891, 0.973, 0.964, 0.832, 0.592, 0.384, 0],
  [0, 0.59, 0.732, 0.761, 0.697, 0.94, 0.961, 0.898, 0.574, 0],
  [0, 0.451, 0.649, 0.893, 1, 0.961, 0.627, 0.518, 0.253, 0],
];
const shelves = [-0.5, -0.428, -0.36, -0.084, -0.03, 0.058, 0.353, 0.406, 0.436, 0.476];

function fracture({ vertices: v, indices: index }: MeshData): MeshData {
  const vertices = new Float32Array(index.length * 12);
  const indices = new Uint32Array(index.length);
  for (let i = 0; i < index.length; i += 3) {
    const a = 12 * index[i],
      b = 12 * index[i + 1],
      c = 12 * index[i + 2];
    const x = v[b] - v[a],
      y = v[b + 1] - v[a + 1],
      z = v[b + 2] - v[a + 2];
    const p = v[c] - v[a],
      q = v[c + 1] - v[a + 1],
      r = v[c + 2] - v[a + 2];
    const face = [y * r - z * q, z * p - x * r, x * q - y * p];
    const length = Math.hypot(...face);
    for (let j = i; j < i + 3; j++) {
      const s = index[j] * 12,
        at = j * 12;
      indices[j] = j;
      vertices.set(v.subarray(s, s + 12), at);
      const hard = v[s + 7] > 0.07 && v[s + 7] < 0.91 ? 0.694 : 0.46;
      const n = face.map((f, k) => v[s + 3 + k] * (1 - hard) + (hard * f) / length);
      const scale = 1 / Math.hypot(...n);
      for (let k = 0; k < 3; k++) vertices[at + 3 + k] = n[k] * scale;
    }
  }
  return { vertices, indices };
}

export function travertine(k: number) {
  const phase = 3.249 * k;
  const rim = profiles[k];
  const squircle = (x: number) => Math.sign(x) * Math.abs(x) ** (0.466 + 0.144 * k);
  return fracture(
    surface(
      16,
      9,
      (u, v) => {
        const angle = (u === 1 ? 0 : u) * Math.PI * 2;
        const i = Math.round(v * 9);
        const y =
          k % 2 === 0
            ? shelves[i]
            : [-0.5, -0.46, -0.36, -0.246, -0.075, 0.092, 0.238, 0.34, 0.421, 0.476][i];
        if (rim[i] === 0) return [0, y, 0];
        const crack = Math.sin(3 * angle + phase + 0.64 * v);
        const tab = 0.032 * Math.cos(7 * angle - v * 5.19 + phase);
        const edge = rim[i] * (0.429 + 0.056 * crack + 0.041 * Math.sin(5 * angle + phase) + tab);
        const distortion = Math.sin(v * Math.PI);
        return [
          edge * squircle(Math.cos(angle)) + 0.211 * y * distortion * Math.sin(phase),
          y +
            distortion *
              (0.037 * crack +
                0.034 * Math.sin(angle - phase) -
                0.61 * tab +
                0.101 * Math.sin(angle + k)),
          -edge * squircle(Math.sin(angle)) + 0.174 * y * distortion * Math.cos(phase),
        ];
      },
      (u, v) => {
        const tint = 0.86 + 0.09 * Math.sin(5.8 * v + phase) + 0.024 * Math.cos(4 * Math.PI * u);
        return [tint, tint, tint, 0.54 + 0.46 * v];
      },
    ),
  );
}

export function stoneField(site: Site, heightAt: HeightAt) {
  const m = sitePose(site),
    stones: Stone[] = [];
  const random = randomStream(Math.abs(Math.round(site.x * 731 + site.z)));
  function bed(x: number, z: number) {
    return heightAt(m[12] + m[0] * x + m[8] * z, m[14] + m[2] * x + m[10] * z);
  }
  function put(
    x: number,
    top: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    wet: number,
    angle = 0,
  ) {
    const floor = bed(x, z);
    if (floor > top + 0.34) return;
    const h = Math.max(height, top - floor + Math.min(0.67, 0.18 * height));
    const center = transformPoint(m, [x, top - h * 0.5, z]);
    stones.push({
      center,
      size: [width, h, depth],
      wet,
      yaw: Math.PI * 0.5 - site.bank + angle,
      oxide: random(),
      shape: Math.floor(random() * 4),
    });
  }
  return { stones, put, bed, random };
}

export function cliffStones(site: Cliff, heightAt: HeightAt) {
  const field = stoneField(site, heightAt);
  const { stones, put, random } = field;
  for (const jet of site.jets) {
    const { x, height: y, lip: z, width: w } = jet;
    put(x, y - 0.24, z + 5, w * 1.77 + 3, 6, 19.4, 1);
    put(x, y + 0.49, z + 12, w * 1.49 + 3, 4, 12.6, 0.97);
    put(x, y + 6.7, z + 17.6, w + 11, 12.4, 7.5, 0.74, 0.22 * random() - 0.11);
    for (const side of [-1, 1]) {
      put(x + side * (0.68 * w + 1.2), y + 1.14 + random(), z + 5, 4, 6, 14, 0.85, side * 0.16);
      put(
        x + side * (0.46 * w + 3.2),
        y + 5.2 + random() * 2.37,
        z + 13,
        6,
        9,
        10.3,
        0.49,
        -side * 0.21,
      );
    }
    for (let i = 0; i < 7; i++) {
      const r = 0.74 + random() ** 2 * 1.83;
      const dx = (i % 2 ? -1 : 1) * (0.38 + random() * 0.23) * w;
      put(x + dx, y + r * 0.43, z + random() * 13, r * 1.33, r, r * 0.97, 0.9, random());
    }
  }
  talus(field);
  return stones;
}

type Field = ReturnType<typeof stoneField>;

function talus({ put, bed, random }: Field) {
  for (const [at, scale] of [
    [-62, 3.91],
    [-40, 6.4],
    [-28, 2.6],
    [-12, 2.11],
    [7, 3.5],
    [27, 5.92],
    [36, 2.39],
    [58, 4.68],
  ]) {
    for (let j = 0; j < 24; j++) {
      const width = j === 0 ? scale * 1.38 : 0.26 + scale * random() ** 3;
      const x = at + (random() - 0.5) * scale * 3.64;
      const y = (random() ** 2 * 0.787 - 0.138) * scale;
      let lo = -19,
        hi = 33;
      for (let i = 0; i < 11; i++) {
        const z = (lo + hi) * 0.5;
        if (bed(x, z) < y) lo = z;
        else hi = z;
      }
      const depth = width * (0.54 + 0.36 * random());
      const z = hi;
      const ground = bed(x, z);
      if (z - 0.53 * Math.hypot(width, depth) < -12 || ground > 9) continue;
      const h = width * (0.239 + 0.376 * random());
      const top = ground + 0.42 * h;
      if (top > 0.056) put(x, top, z, width, h, depth, 1 - 0.42 * random(), random() * 1.72 - 0.86);
    }
  }
}

export function solid(stone: Stone) {
  return stone.size[1] > 3.4 && stone.size[0] > 3 && stone.center[1] + 0.5 * stone.size[1] > 3.4;
}

export function rockFace(site: Cliff, heightAt: HeightAt) {
  const { bed } = stoneField(site, heightAt);
  const width = site.id === "fork" ? 98 : 122;
  const height = site.jets[0].height - 9.6;
  const offset = site.id === "fork" ? -12 : 0;
  const ribs = (x: number, y: number) =>
    0.58 * Math.sin(x * 0.431 + y * 0.021) +
    0.29 * Math.cos(x * 0.91 - y * 0.038) +
    0.13 * Math.sin(y * 0.46 + x * 0.1);
  return surface(
    80,
    Math.ceil(height * 0.382),
    (u, v) => {
      const y = v * height;
      const span = 0.74 + 0.142 * Math.cos(y * 0.047) + 0.077 * Math.sin(y * 0.181);
      const drift = 4.7 * Math.sin(0.071 * y) - 0.15 * v * width;
      const x = width * span * (0.5 - u) + offset + drift;
      let lo = -22,
        hi = 184;
      for (let i = 0; i < 12; i++) {
        const mid = (lo + hi) * 0.5;
        if (bed(x, mid) < y) lo = mid;
        else hi = mid;
      }
      const flutes = ribs(x, y);
      const terraces =
        0.6 * Math.sin(y * 0.371 + x * 0.036) + 0.4 * Math.sin(y * 1.149 + 0.48 * flutes);
      const edge = Math.min(Math.min(u, 1 - u) * width, Math.min(v, 1 - v) * height);
      const skirt = Math.max(0, 1 - edge / (7.4 + 4.6 * flutes));
      const relief = 1.24 + 0.72 * flutes + 0.371 * terraces - 5.1 * skirt;
      return [x, y, hi - relief];
    },
    (u, v, [x, y]) => {
      const channel = Math.abs(u - 0.5) * 2;
      const pigment = Math.min(1, Math.max(0, 1.13 - 1.31 * channel + 0.28 * ribs(x, y)));
      const shade = 0.092 + 0.176 * pigment + 0.022 * v;
      return [shade, shade, shade, 0.847];
    },
  );
}
