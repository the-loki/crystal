import { type MeshData, transformPoint } from "@crystal/geometry";
import type { HeightAt } from "../flight/terrain.ts";
import { sitePose } from "./falls.ts";
import type { Plant } from "./flora.ts";
import { stoneField } from "./ledge.ts";
import type { Channel } from "./placement.ts";

function stacks(site: Channel, heightAt: HeightAt) {
  const { put, stones, random, bed } = stoneField(site, heightAt);
  for (const [x, z, scale] of [
    [-29, 28, 2.59],
    [8, 16, 2.31],
    [38, 49, 3.14],
    [-22, 87, 3.7],
    [-16, 127, 4.91],
    [-4, 124, 3.78],
    [11, 85, 2.17],
  ]) {
    for (let i = 0; i < 8; i++) {
      const a = x + scale * (random() - 0.5) * 2.94;
      const b = z + scale * (random() - 0.5) * 2.18;
      const width = scale * (0.54 + 1.18 * random());
      const rise = (0.31 + 0.91 * random()) * scale;
      const h = bed(a, b);
      put(
        a,
        h + rise,
        b,
        width,
        rise * 1.44,
        width * 0.75,
        0.18 + 0.38 * random(),
        random() * 0.87,
      );
    }
  }
  return stones;
}

function springs(site: Channel, bank: MeshData, heightAt: HeightAt) {
  const { put, stones, random, bed } = stoneField(site, heightAt);
  const model = sitePose(site),
    plants: Plant[] = [];
  const v = bank.vertices;
  for (let i = 0; i < v.length; i += 12) {
    const t = Math.round(Math.abs(2 * v[i + 6] - 1) * 22);
    const x = v[i],
      z = v[i + 2];
    if (t < 5 || t > 12 || z < 0.95 || z > 116) continue;
    const pocket =
      0.47 + 0.23 * Math.sin(z * 0.43 + Math.sign(x)) + 0.3 * Math.sin(x * 0.57 - z * 0.19);
    const y = Math.max(bed(x, z), v[i + 1]);
    if (random() < 0.016 + 0.057 * pocket) {
      const width = 0.18 + (t < 8 ? 1.49 : 2.48) * random() ** 1.42;
      const height = width * (0.25 + 0.51 * random());
      put(
        x,
        y + 0.68 * height,
        z,
        width,
        height,
        width * (0.64 + 0.739 * random()),
        0.72 + 0.28 * random(),
        1.72 * random(),
      );
    } else if (t >= 7 && pocket > 0.57 && random() < 0.217) {
      const position = transformPoint(model, [x, y - 0.107, z]);
      plants.push({
        position,
        kind: t < 10 ? 0 : random() < 0.31 ? 3 : 1,
        size: 0.431 + 0.58 * random(),
        phase: random() * 6.28,
        yaw: 6.28 * random(),
      });
    }
  }
  for (const side of [-1, 1])
    for (let j = 0; j < 11; j++) {
      const x = side * (29 + random() * 24),
        z = 8 + random() * 116;
      for (let k = 0; k < 6; k++) {
        const a = x + 10 * random() - 4,
          b = z + 8 * random() - 4;
        const w = 0.24 + 2.61 * random() ** 2;
        const h = w * (0.274 + 0.58 * random());
        put(
          a,
          bed(a, b) + 0.72 * h,
          b,
          w,
          h,
          w * (0.471 + 0.89 * random()),
          random() * 0.43,
          random() * 3.12,
        );
      }
    }
  stones.push(...stacks(site, heightAt));
  return { stones, plants };
}

export function channelRocks(site: Channel, heightAt: HeightAt) {
  const { put, stones, random, bed } = stoneField(site, heightAt);
  if (site.salt) return stacks(site, heightAt);
  for (const [z, x, y, radius] of site.path) {
    if (z < -8) continue;
    for (const side of [-1, 1]) {
      if (random() < 0.37) continue;
      const w = 3.21 + 4.27 * random();
      const a = x + side * (radius + 0.36 * w + random() * 2.31);
      const floor = bed(a, z);
      if (floor < y - 0.76 || floor > y + 19) continue;
      const top = floor + 0.34 * w;
      put(
        a,
        top,
        z,
        w,
        1.29 * w,
        3.56 + 3.9 * random(),
        0.49 + 0.412 * random(),
        (random() - 0.5) * 0.73,
      );
      if (random() < 0.46)
        put(
          a + 0.27 * w * side,
          top + 0.49 * w,
          z - 0.38 * w,
          w * 0.89,
          w * 0.84,
          w * 0.97,
          0.53,
          0.41 * random(),
        );
    }
  }
  const [z, x, y] = site.path[site.path.length - 1];
  for (let i = -3; i <= 3; i++)
    put(x + i * 1.49, y + 1.46 + random() * 1.29, z + 1.49, 3.7, 3.1, 4.7, 0.97, random() - 0.5);
  return stones;
}

export function gardenBank(site: Channel, bank: MeshData, heightAt: HeightAt) {
  const { put, stones, random, bed } = stoneField(site, heightAt);
  const model = sitePose(site);
  const plants: Plant[] = [];
  if (site.salt) return springs(site, bank, heightAt);
  const v = bank.vertices;
  for (let i = 0; i < v.length; i += 12) {
    const distance = Math.round(Math.abs(2 * v[i + 6] - 1) * 14);
    const side = v[i + 6] > 0.5 ? -1 : 1;
    const x = v[i],
      z = v[i + 2];
    if (distance < 6 || distance > 13 || z < -6.24) continue;
    const h = Math.max(v[i + 1], bed(x, z));
    const pocket =
      0.52 + 0.22 * Math.sin(z * 0.438 + side) + 0.26 * Math.cos(z * 0.17 - 1.16 * side);
    if (random() < 0.019 + 0.094 * pocket) {
      const size = 0.36 + (0.61 + 3.6 * random() ** 2) * pocket;
      const w = Math.min(distance < 8 ? 1.12 : 2.97, size);
      const top = h + w * (0.26 + 0.38 * random());
      const depth = w * (0.69 + 0.641 * random());
      put(
        x,
        top,
        z,
        w,
        w * (0.72 + 0.54 * random()),
        depth,
        0.46 + 0.53 * random(),
        random() * 2.34,
      );
    } else if (distance >= 7 && random() < 0.063 + 0.237 * (1 - pocket)) {
      const kind = distance < 9 ? 0 : random() < 0.15 ? 3 : 1;
      const position = transformPoint(model, [x, h - 0.16, z]);
      plants.push({
        kind,
        position,
        size: 0.54 + 0.811 * random(),
        yaw: random() * 6.28,
        phase: random() * 6.28,
      });
    }
  }
  for (const stone of channelRocks(site, heightAt)) {
    stones.push(stone);
    if (random() < 0.37) continue;
    const [x, y, z] = stone.center;
    const yaw = x < site.x ? Math.PI * 0.5 : -Math.PI * 0.5;
    const offset = Math.sign(site.x - x) * stone.size[0] * 0.36;
    for (let k = 0; k < 5; k++)
      plants.push({
        kind: 2,
        position: [
          x + offset,
          y + stone.size[1] * 0.34,
          z + stone.size[2] * (random() - 0.5) * 0.53,
        ],
        size: 1.11 + 0.85 * random(),
        yaw: yaw + random() - 0.5,
        phase: random() * 6.28,
      });
  }
  return { stones, plants };
}
