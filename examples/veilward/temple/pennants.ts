import { surface, transform, type Vec3 } from "@crystal/geometry";
import type { Site, Update } from "./kit.ts";
import {
  alloy,
  copper,
  curve,
  dark,
  flame,
  Mason,
  oldGold,
  patina,
  random,
  vermilion,
  zero,
} from "./masonry.ts";
import { gates, span } from "./thresholds.ts";

function garland(rails: Mason, flags: Float32Array[]) {
  const rng = random(131174);
  for (const [z, h] of gates) {
    const y = 9.73 * h;
    const catenary = curve([-span, y, z], [0, y - 2.78, z + 0.36], [span, y, z]);
    if (z < 0) rails.trace(catenary, 0.049, alloy, 34, 7);
    for (let j = 0; z < 0 && j < 23; j++) {
      const p = catenary((j + 1) / 24);
      if (j % 5 !== 1) {
        flags.push(transform(p, [0, rng(-0.36, 0.24), 0], [0.49, rng(0.61, 0.973), 0.46]));
      } else {
        rails.wire([p, [p[0], p[1] - 0.471, p[2]]], 0.014, oldGold, 5);
        rails.drum([p[0], p[1] - 0.498, p[2]], 0.152, 0.216, patina, 0.072, 7);
        rails.ell([p[0], p[1] - 0.719, p[2]], [0.063, 0.089, 0.063], flame, zero, 7);
      }
    }
    for (const s of [-1, 1]) {
      const x = s * span;
      const tip: Vec3 = [x + s * 3.11, 9.092 * h, z - 0.55];
      rails.wire([[x, 8.62 * h, z - 0.54], tip], 0.065, copper);
      rails.wire([[x + s * 1.073, 7.81 * h, z - 0.682], tip], 0.04, alloy);
      flags.push(
        transform(
          [x + s * 2.24, 8.91 * h, z - 0.572],
          [0, 0.066 * s, 0],
          [1.408, 7.851 * h, 1.354],
        ),
      );
      flags.push(transform([x, 7.011 * h, z - 1.701], [0, 0, 0], [0.733, 3.93 * h, 0.893]));
      rails.wire(
        [
          [x, 7.267 * h, z - 1.083],
          [x, 7.027 * h, z - 1.721],
        ],
        0.065,
        copper,
      );
      rails.wire(
        [
          [x - 0.479, 7.018 * h, z - 1.722],
          [x + 0.479, 7.018 * h, z - 1.722],
        ],
        0.047,
        oldGold,
      );
    }
  }
}

function stays(rails: Mason, flags: Float32Array[]) {
  const rng = random(72251);
  for (const s of [-1, 1]) {
    const x = s * (span - 0.342);
    const line = curve([x, 7.391, 16.4], [x, 0.964, 24.5], [x, 7.671, 33.16]);
    const low = curve([x, 4.013, 16.4], [x, -1.15, 24.47], [x, 4.24, 33.16]);
    rails.trace(line, 0.146, patina, 28, 9);
    rails.trace(low, 0.119, dark, 26, 8);
    for (let j = 0; j < 15; j++) {
      const t = (j + 1) / 16;
      const a = line(t),
        b = low(t);
      rails.wire([a, b], 0.043, alloy);
      for (const p of [a, b]) {
        rails.drum(p, 0.186, 0.27, copper, 0.201, 8, [1.571, 0, 0]);
      }
      if (j % 3 !== 1 && (s < 0 || j < 3 || j > 10))
        flags.push(transform(a, [0, 1.512 + rng(-0.15, 0.11), 0], [0.59, rng(0.86, 2.16), 0.86]));
    }
    for (const z of [-17.36, 33.1]) {
      const anchor: Vec3 = [s * span, 7.827, z];
      const end: Vec3 = [s * (z < 0 ? 21 : 23), 3.728, z + 17];
      rails.trace(
        curve(anchor, [s * 18.627, z < 0 ? 0.551 : 2.632, z + 7.19], end),
        0.077,
        alloy,
        25,
        8,
      );
    }
  }
}

function banner() {
  return surface(
    20,
    22,
    (u, v) => {
      const tail =
        0.197 * Math.abs(u * 2 - 1) + 0.027 * Math.sin(34 * u) - 0.045 * Math.cos(63 * u);
      const taper = 1 - 0.16 * v;
      const x = (u - 0.5) * taper + 0.099 * Math.sin(8 * v) * v;
      const ripple = Math.sin(u * 17 + v * 5.51) * 0.041 + Math.cos(3.31 * v + u * 27) * 0.022;
      return [x, -v * (0.82 + tail * v ** 5), ripple + 0.21 * Math.sin(3.71 * v + u * 0.36) * v];
    },
    vermilion,
  );
}

export function pennants(site: Site): Update {
  const rails = new Mason(),
    flags: Float32Array[] = [];
  garland(rails, flags);
  stays(rails, flags);
  site.add("bronze", rails.finish());
  const row = site.add("silk", banner(), flags);
  let last = -1;
  return (_, time) => {
    if (last === time) return;
    last = time;
    for (const m of flags) {
      const phase = time * 1.667 - m[12] * 0.28 - m[14] * 0.197;
      m[4] = m[5] * (0.113 * Math.sin(phase) + 0.092 + 0.046 * Math.cos(phase * 2.33));
      m[6] = m[5] * (-0.072 + 0.118 * Math.cos(phase) + 0.056 * Math.sin(phase * 2.83));
    }
    row.revision++;
  };
}
