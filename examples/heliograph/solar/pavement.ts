import { type MeshData, surface, transform, type Vec3 } from "@crystal/geometry";
import { courts, runout } from "./apron.ts";
import { receiver } from "./field.ts";
import {
  amber,
  ceramic,
  concrete,
  Frame,
  iron,
  orange,
  origin,
  ramp,
  type Site,
  tau,
} from "./frame.ts";

const loops = [775, 1354, 2048, 2736];
const shoulders = [-16, -12, 0, 12, 16];

function road(
  length: number,
  steps: number,
  y: number,
  point: (cross: number, t: number) => Vec3,
): MeshData {
  const strip = surface(4, steps, (u, v) => {
    const d = shoulders[Math.round(u * 4)];
    const [x, , z] = point(d, v);
    return [x, Math.abs(d) > 12 ? -0.43 : y - 0.0014 * Math.abs(d), z];
  });
  // Carry metres along the ribbon so paint spacing survives changes in radius.
  for (let i = 0; i < strip.vertices.length; i += 12) {
    strip.vertices[i + 6] = shoulders[Math.round(strip.vertices[i + 6] * 4)];
    strip.vertices[i + 7] *= length;
  }
  return strip;
}

function serviceRadius(a: number) {
  const x = receiver[0] - origin[0],
    z = receiver[2] - origin[2];
  const along = (Math.sin(a) * x + Math.cos(a) * z) / Math.hypot(x, z);
  return 628 + 83 * ramp(along, 0.821, 0.969);
}

function roads(f: Frame) {
  f.add(
    road(4050, 192, 0.241, (d, v) => {
      const a = tau * v,
        r = serviceRadius(a) + d;
      return [r * Math.sin(a), 0, r * Math.cos(a)];
    }),
  );
  for (const r of loops) {
    f.add(
      road(tau * r, 384, 0.408, (d, v) => [
        (r + d) * Math.sin(tau * v),
        0,
        (r + d) * Math.cos(tau * v),
      ]),
    );
  }
  for (const { x, z } of courts) {
    const start = z + runout;
    const length = Math.sqrt(628 ** 2 - x ** 2) - start;
    f.add(road(length, 1, 0.196, (d, v) => [x - d, 0, start + v * length]));
  }
  for (let i = 0; i < 12; i++) {
    const a = (tau * i) / 12;
    const start = i % 3 ? serviceRadius(a) - 3 : 433;
    const length = 2796 - start;
    f.add(
      road(length, 1, 0.297, (d, v) => {
        const r = start + v * length;
        return [r * Math.sin(a) - d * Math.cos(a), 0, r * Math.cos(a) + d * Math.sin(a)];
      }),
    );
  }
  for (const side of [-1, 1]) {
    f.add(
      road(1004, 64, 0.336, (d, t) => {
        const z = 1004 * (t - 0.5);
        const split = Math.min(1, Math.max(0, (Math.abs(z) - 391) / 102));
        return [side * (67 - 53 * split * split * (3 - 2 * split)) - d, 0, z];
      }),
    );
  }
}

function grades(f: Frame) {
  f.add(
    surface(
      200,
      2,
      (u, v) => {
        const r = v === 0 ? 0 : v === 1 ? 735 : 727;
        return [r * Math.sin(-tau * u), v === 1 ? -0.46 : 0.141, r * Math.cos(tau * u)];
      },
      [0.331, 0.322, 0.298, 0.7],
    ),
  );
  for (const [from, to] of [
    [791, 1327],
    [1384, 2024],
    [2072, 2712],
  ]) {
    for (let sector = 0; sector < 12; sector++) {
      f.add(
        surface(
          24,
          1,
          (u, v) => {
            const r = from + (to - from) * v;
            const a = (sector * tau) / 12 + 23 / r + (1 - u) * (tau / 12 - 46 / r);
            return [r * Math.sin(a), 0.083, r * Math.cos(a)];
          },
          [0.267, 0.198, 0.143, 0.5],
        ),
      );
    }
  }
}

function beacons(site: Site) {
  const posts = new Frame();
  posts.drum([0, 0.51, 0], 1.92, 0.986, concrete, 1.67, 6);
  posts.drum([0, 2, 0], 0.564, 3.5, orange, 0.384, 6);
  posts.drum([0, 3.827, 0], 0.717, 1.12, amber, 0.655, 6);
  posts.drum([0, 4.47, 0], 0.78, 0.31, iron, 0.72, 6);
  posts.block([0, 2.163, 0], [1.621, 0.493, 1.336], ceramic);
  const anchors: Float32Array[] = [];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 46; i++) {
      const z = 526 + 49 * i;
      if (loops.some((r) => Math.abs(z - r) < 21)) continue;
      anchors.push(transform([origin[0] + s * 18.2, 180, origin[2] + z]));
    }
  }
  site.add(posts.finish(), anchors);
}
export function pavement(site: Site) {
  const f = new Frame();
  roads(f);
  grades(f);
  site.add(f.finish(), [transform(origin)], 1402).castShadow = false;
  beacons(site);
}
