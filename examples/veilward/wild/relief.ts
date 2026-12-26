import { merge, surface, type Vec3 } from "@crystal/geometry";
import { mapStone } from "../temple/kit.ts";
import { random, tau } from "../temple/masonry.ts";
import type { Site } from "./site.ts";

function smooth(t: number) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}
function mix(a: number, b: number, t: number) {
  return a + (b - a) * t;
}
function hash(x: number, y: number) {
  let n = Math.imul(x, 1597334677) ^ Math.imul(y, 3812015801);
  n = Math.imul(n ^ (n >>> 16), 2246822519);
  return ((n ^ (n >>> 13)) >>> 0) / 4294967296;
}
function noise(x: number, y: number) {
  const a = Math.floor(x),
    b = Math.floor(y);
  const t = smooth(x - a);
  return mix(
    mix(hash(a, b), hash(a + 1, b), t),
    mix(hash(a, b + 1), hash(a + 1, b + 1), t),
    smooth(y - b),
  );
}

// Sampling the same field on a circle keeps both ends of the panorama coincident.
function panorama(u: number, v: number): Vec3 {
  const x = -Math.sin(tau * u),
    z = Math.cos(tau * u);
  const shoulder = noise(x * 7, z * 7);
  const spur = noise(x * 26, z * 26);
  const line = noise(x * 57 - v * 0.56, z * 57 + v * 0.34);
  const scree = noise(x * 133 + v * 9, z * 133 - v * 21);
  const r = 88 + 37 * shoulder + 14 * spur + 31 * v ** 2 + 7 * line + 2.97 * scree;
  const fade = z > 0.5 ? smooth((Math.abs(x) - 0.242) * 3.374) : 1;
  const high = 31 + 64 * shoulder + 23 * spur - 11 * line + 6 * scree;
  const y = mix(-29, mix(13 + 21 * spur, high, fade), v) + 1.6 * (scree - 0.5);
  return [x * r, y, z * (r + 44) + 34];
}

// Horizontal changes in slope cut shelves into the larger vertical fissures.
function outcrop(q: number, v: number, seed: number) {
  const low = noise(q * 0.041, seed);
  const rise = noise(q * 0.088 + seed, v * 0.962);
  const fault = noise(q * 0.271 + seed * 6.17, v * 2.612);
  const flutes = noise(q * 0.769 - v * 1.103, seed + v * 4.376);
  const grit = noise(q * 1.937 + v * 3.61, v * 31.893 + seed);
  const peak = 15.554 + 36.472 * low + 19.374 * rise - 6.841 * fault - 4.381 * flutes;
  const ledge = smooth((v - 0.33) * 7.3) + smooth((v - 0.666) * 12.31);
  const slope = smooth((v - 0.726) * 3.61);
  const width =
    28.264 +
    ledge * 3.649 +
    slope * 19.731 +
    7.397 * low +
    5.121 * rise +
    3.842 * fault +
    2.31 * flutes +
    1.131 * grit;
  const y = mix(-27.657, peak, 1.167 * v - 0.169 * slope) + grit * 0.821 + flutes * 0.476;
  return [width, y];
}
function bank(u: number, v: number, side: number): Vec3 {
  const z = (side > 0 ? u : 1 - u) * 237 - 89;
  const [x, y] = outcrop(z, v, side * 31);
  return [side * x, y, z];
}
function end(u: number, v: number): Vec3 {
  const x = (u - 0.5) * 145;
  const [z, y] = outcrop(x, v, 718);
  return [x, y, -z - 12.3];
}
function canopy(site: Site) {
  const rng = random(27114);
  for (const s of [-1, 0, 1]) {
    const steps = s ? 278 : 152,
      height = s ? 63 : 56;
    for (let i = 2; i < steps - 1; i++) {
      const u = i / steps;
      const spot = (v: number) => {
        const row = Math.floor(v * height) / height;
        return s ? bank(u, row, s) : end(u, row);
      };
      const [x, y, z] = spot(rng(0.758, 0.996));
      const tint: Vec3 = [rng(0.621, 1.1), rng(0.734, 1.093), rng(0.683, 1.16)];
      if (i % 2 === 1) {
        const tall = rng() < 0.372;
        site.plants.push({
          kind: tall ? "banyan" : "palm",
          position: [x, y - 0.352, z],
          height: tall ? rng(7.46, 14.11) : rng(5.61, 9.83),
          tint,
        });
      }
      if (rng() > 0.31)
        site.plants.push({
          kind: "shrub",
          position: spot(rng(0.66, 0.919)),
          height: rng(1.423, 4.89),
          tint,
        });
      if (rng() > 0.423) {
        const [a, b, c] = spot(rng(0.517, 0.862));
        site.plants.push({
          kind: "ivy",
          position: [a - 0.293 * s, b, c + (s ? 0 : 0.314)],
          height: rng(3.19, 8.772),
          tint,
        });
      }
      if (rng() > 0.61) {
        const [a, b, c] = spot(rng(0.341, 0.517));
        site.plants.push({
          kind: "palm",
          position: [a, b - 0.417, c],
          height: rng(6.573, 11.62),
          tint,
        });
      }
    }
  }
}
export function relief(site: Site) {
  site.add("ridge", surface(531, 29, panorama, [0.198, 0.281, 0.304]));
  const cuts = [-1, 1].map((s) => surface(278, 63, (u, v) => bank(u, v, s)));
  cuts.push(surface(152, 56, end));
  site.add("bluff", mapStone(merge(cuts.map((mesh) => ({ mesh }))), 7.871));
  canopy(site);
}
