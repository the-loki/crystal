import { surface } from "@crystal/geometry";
import type { HeightAt } from "../flight/terrain.ts";
import { stoneField } from "./ledge.ts";
import { type Channel, channels } from "./placement.ts";
import { gardenBank } from "./riparian.ts";

export function openChannels(heightAt: HeightAt) {
  return channels.filter((site) => {
    const { bed } = stoneField(site, heightAt);
    const [z0, x0] = site.path[0];
    const [z, x, y] = site.path[site.path.length - 1];
    const level = bed(x, z);
    return bed(x0, z0) < -0.4 && level < y && level > y - 5;
  });
}
interface Station {
  x: number;
  y: number;
  z: number;
  left: number;
  right: number;
  speed: number;
  sky: number;
  elapsed: number;
}
function width(
  bed: HeightAt,
  x: number,
  y: number,
  z: number,
  radius: number,
  side: number,
  salt: boolean,
) {
  const ridge = 0.137 * Math.sin(z * 0.57 + 0.68 * side) + 0.086 * Math.sin(z * 1.07 + side);
  const drift =
    0.227 * Math.cos(z * 0.344 + side * 1.39) + 0.173 * Math.sin(z * 0.207 + side * 0.74);
  let lo = 0,
    hi = radius * (salt ? 1 + drift + 0.53 * ridge : 1 + ridge);
  for (let k = 0; k < 8; k++) {
    const d = (lo + hi) * 0.5;
    if (bed(x + d * side, z) < y - 0.142) lo = d;
    else hi = d;
  }
  return Math.min(15.78, Math.max(0.23, hi));
}
function survey({ path, salt }: Channel, bed: HeightAt) {
  const sections: Station[] = [];
  let elapsed = 0;
  for (let i = 1; i < path.length; i++) {
    const [z0, x0, y0, r0] = path[i - 1],
      [z1, x1, y1, r1] = path[i];
    const length = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.ceil(length * 2);
    const gradient = (y1 - y0) / length;
    const drop = 0.365 + 0.118 * Math.sin(3.47 * i);
    for (let k = i === 1 ? 0 : 1; k <= n; k++) {
      const t = k / n;
      const z = z0 + (z1 - z0) * t;
      const x = x0 + (x1 - x0) * t;
      const step = Math.min(1, t / drop);
      const ease = salt && z > 0 ? 0.091 * t + 0.909 * step * step * (3 - 2 * step) : t;
      const slope = salt && z > 0 ? 0.091 + (0.909 * 6 * step * (1 - step)) / drop : 1;
      const y = y0 + (y1 - y0) * ease;
      const lobe = salt
        ? 0.995 + 0.307 * Math.cos(0.42 * z) + 0.162 * Math.sin(z * 0.226 - 0.47)
        : 1;
      const r = (r0 + (r1 - r0) * t) * lobe;
      const left = width(bed, x, y, z, r, -1, salt);
      const right = width(bed, x, y, z, r, 1, salt);
      const speed = Math.min(8.7, 0.87 + Math.sqrt(gradient * 47.6 * slope));
      if (k) elapsed += length / (n * speed);
      const shelter = (side: number) =>
        Math.max(0, ...[11, 32, 91].map((d) => (bed(x + d * side, z) - y) / d));
      const sky = 1 / (1 + 1.7 * (shelter(1) + shelter(-1)));
      sections.push({ x, y, z, left, right, speed, elapsed, sky: Math.max(0.134, sky) });
    }
  }
  return sections;
}

function crestLine(x: number, z: number) {
  const bend =
    1.51 * Math.sin(x * 0.287 + z * 0.097) +
    0.462 * Math.cos(x * 0.674 - 0.132 * z) +
    0.221 * Math.sin(x * 1.13 + 0.061 * z);
  return z + bend * Math.max(0, Math.min(1, (z - 0.5) * 0.114, (117 - z) * 0.104));
}
function apron(
  { x, z, left, right, y }: Station,
  bed: HeightAt,
  side: number,
  t: number,
): [number, number, number] {
  const radius = side < 0 ? left : right;
  const ridge = 0.78 * Math.sin(0.47 * z + side) + 0.44 * Math.sin(1.52 * z + side * 0.5);
  const flare = 19.27 + 3.41 * Math.cos(0.19 * z + side * 2.9) + 1.8 * ridge;
  const span = radius * 0.96;
  const p = t < 7 ? (span * t) / 7 : span + flare * ((t - 7) / 15) ** 1.43;
  const a = x + side * p;
  const depth = crestLine(a, z);
  const ground = bed(a, depth);
  const tufa = 0.089 * Math.sin(z * 2.04) + 0.07 * Math.sin(a * 2.74 + ridge);
  const lip = [
    -0.34, -0.39, -0.35, -0.31, -0.24, -0.16, -0.061, 0.051, 0.139, 0.128, 0.087, -0.176, -0.143,
    -0.041, 0.014, -0.28, -0.263, -0.102, -0.085, -0.34, -0.42, -0.42, -0.39,
  ][t];
  const blend = Math.min(1, Math.max(0, (t - 11) / 11));
  const crest = y + lip + Math.min(1, Math.max(0, (t - 6) * 0.28)) * tufa;
  const h = crest + (ground - 0.42 - crest) * blend;
  const taper = Math.min(1, Math.max(0, (z + 8) / 12), Math.max(0, (117 - z) / 4));
  return [a, h - (1 - taper) * 1.53, depth];
}

function banks(sections: Station[], bed: HeightAt, salt: boolean) {
  const steps = sections.length - 1;
  return surface(
    salt ? 44 : 28,
    steps,
    (u, v) => {
      const row = sections[Math.round(steps * v)];
      if (salt) return apron(row, bed, u > 0.5 ? -1 : 1, Math.round(Math.abs(2 * u - 1) * 22));
      const { x, y, z, left, right } = row;
      const side = u > 0.5 ? -1 : 1;
      const radius = u > 0.5 ? left : right;
      const t = Math.round(Math.abs(2 * u - 1) * 14);
      const lip = radius * 0.97;
      const ridge = Math.sin(z * 1.078 + 2.6 * side) + 0.56 * Math.cos(z * 2.36 + side);
      const depth = t < 7 ? (t / 7) * lip : lip + (t - 7) * (0.62 + 0.104 * ridge);
      const a = x + side * depth;
      const ground = bed(a, z);
      const crown = 0.45 + 0.16 * ridge + 0.184 * Math.sin(z * 0.384 + side);
      const relief = [
        -0.44, -0.36, -0.32, -0.24, -0.159, -0.128, -0.081, 0.061, 0.154, 0.278, 0.333, 0.253,
        0.351, 0.129, -0.24,
      ][Math.round(t)];
      const wet = t <= 6 ? y + relief : y + relief * (0.914 + crown);
      const transition = Math.max(0, (t - 10) / 4);
      const top = wet + (ground - 0.32 - wet) * transition;
      return [a, top - Math.max(0, 1 - 34 * Math.min(v, 1 - v)) * 0.81, z];
    },
    (u, v) => {
      const grain = 0.041 * Math.sin(u * 46 + v * 27);
      const value = salt ? 0.962 : 0.53;
      return [value + grain, value + 0.31 * grain, value - 0.39 * grain, 0.93];
    },
  );
}

function current(sections: Station[], salt: boolean) {
  const steps = sections.length - 1;
  const mesh = surface(
    salt ? 38 : 14,
    steps,
    (u, v) => {
      const { x, y, z, left, right, speed } = sections[Math.round(steps * v)];
      const a = (1 - 2 * u) * (u > 0.5 ? left : right);
      const surge = speed * 0.009 * Math.sin(z * 2.41 + a * 1.42) * Math.sin(Math.PI * u);
      return [x + a, y + surge, salt ? crestLine(x + a, z) : z];
    },
    (_, v) => {
      const { speed, left, right, sky } = sections[Math.round(steps * v)];
      return [speed / 8, (left + right) / 32, salt ? 1 : 0, sky];
    },
  );
  for (let i = 0; i < mesh.vertices.length; i += 12) {
    const v = mesh.vertices[i + 7];
    mesh.vertices[i + 7] = sections[Math.round(v * steps)].elapsed;
  }
  return mesh;
}

export function stream(site: Channel, heightAt: HeightAt) {
  const { bed } = stoneField(site, heightAt);
  const sections = survey(site, bed);
  const bank = banks(sections, bed, site.salt);
  return {
    ...gardenBank(site, bank, heightAt),
    sections,
    bed: bank,
    water: current(sections, site.salt),
  };
}
