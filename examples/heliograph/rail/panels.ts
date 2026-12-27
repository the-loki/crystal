import type { MeshData } from "@crystal/geometry";
import type { Instance } from "@crystal/renderer";
import { sign } from "../quarry/sign.ts";
import {
  amber,
  chalk,
  Frame,
  glass,
  ink,
  iron,
  oxblood,
  saffron,
  sides,
  steel,
  wine,
  zinc,
} from "./paint.ts";
import type { Yard } from "./yard.ts";

// Project in car space once. A world-space finish would slide along a
// passing train when the body banks on and off the grade.
export function panelUV({ vertices: v }: MeshData, kind: number) {
  for (let i = 0; i < v.length; i += 12) {
    const x = Math.abs(v[i + 3]),
      y = Math.abs(v[i + 4]),
      z = Math.abs(v[i + 5]);
    v[i + 6] = z + 0.238 > x && y < 0.908 ? v[i] : v[i + 2];
    v[i + 7] = y >= 0.908 ? v[i] : v[i + 1];
    if (kind === 2230) {
      v[i + 6] = v[i + 2];
      v[i + 7] = v[i];
    }
    if (kind === 2213 && z < 0.8) {
      v[i + 6] = v[i + 2];
      v[i + 7] = 5.23 + 3.188 * Math.atan2(v[i + 1] - 5.23, Math.abs(v[i]));
    }
  }
}

function door(f: Frame, s: number) {
  const x = 3.792 * s,
    z = 2.348;
  f.block([x, 5.638, z], [0.129, 4.441, 2.473], ink, 0.057);
  f.block([3.867 * s, 5.644, z], [0.057, 4.28, 2.285], oxblood);
  f.block([3.902 * s, 6.711, z], [0.091, 1.53, 1.788], ink, 0.042);
  f.block([3.944 * s, 6.757, z], [0.043, 1.266, 1.524], glass);
  f.block([3.932 * s, 5.493, z], [0.092, 0.247, 2.36], chalk);
  f.block([3.935 * s, 4.877, z + s * 0.761], [0.107, 0.409, 0.143], steel);
  for (const t of sides) {
    const w = z + t * 1.184;
    f.pipe(
      [
        [s * 3.83, 2.521, w],
        [s * 4.025, 2.789, w],
        [s * 4.025, 5.72, w],
        [s * 3.794, 5.951, w],
      ],
      0.053,
      zinc,
    );
    for (let i = 0; i < 3; i++)
      f.block([s * 3.971, 3.082 + i * 1.021, w], [0.151, 0.164, 0.17], steel);
  }
  for (let i = 0; i < 4; i++) {
    f.block([s * 3.42, 1.833 + i * 0.438, z], [1.194, 0.147, 1.662], steel);
    f.block([s * 4.013, 1.844 + i * 0.438, z], [0.089, 0.102, 1.683], i ? iron : saffron);
  }
}

function cabFlank() {
  const f = new Frame();
  for (const s of sides) {
    door(f, s);
    const turn = [0, (s * Math.PI) / 2, 0] as const;
    f.add(sign("HX-25", 0.634, [0.91, 0.822, 0.665, 0]), [s * 3.814, 4.644, 7.617], turn);
    f.add(sign("HELIO", 0.424, chalk), [s * 3.807, 4.917, -3.667], turn);
    for (let i = 0; i < 4; i++) {
      const d = -12.114 + i * 3.306;
      f.block([3.862 * s, 6.78, d], [0.155, 1.669, 3.062], ink);
      for (let j = 0; j < 6; j++) {
        f.block([3.938 * s, 6.119 + j * 0.262, d], [0.17, 0.114, 2.916], iron, 0, [
          0,
          0,
          0.353 * s,
        ]);
      }
      f.block([3.823 * s, 5.81, d], [0.229, 0.174, 3.083], steel);
      f.block([3.826 * s, 7.712, d], [0.248, 0.156, 3.085], chalk);
    }
    for (let i = 0; i < 3; i++) {
      const d = -12.32 + i * 2.2;
      f.block([3.79 * s, 4.936, d], [0.079, 1.134, 2.126], oxblood);
      f.block([3.833 * s, 4.937, d], [0.071, 1.057, 2.017], wine);
      f.block([3.884 * s, 5.232, d], [0.073, 0.118, 0.397], iron);
    }
    f.block([s * 3.687, 2.964, -6.937], [0.262, 0.31, 13.496], ink);
    f.block([s * 3.798, 2.959, -13.183], [0.107, 0.169, 0.812], amber);
    for (let i = 0; i < 3; i++)
      f.beam(
        [s * 3.807, 4.096, -0.593 + i * 0.464],
        [s * 3.807, 5.166, -1.322 + i * 0.464],
        0.169,
        0.142,
        saffron,
      );
  }
  return f.finish();
}

function powerFlank() {
  const f = new Frame();
  for (const s of sides) {
    f.block([s * 3.728, 5.93, 0], [0.191, 2.42, 3.463], steel);
    f.block([s * 3.854, 5.93, 0], [0.134, 2.299, 3.155], wine);
    f.add(sign("AX", 1.08, chalk), [s * 3.956, 5.867, 0], [0, (s * Math.PI) / 2, 0]);
    for (const t of sides) {
      for (let i = 0; i < 3; i++) {
        const d = t * (4.027 + i * 3.935);
        f.block([s * 3.662, 5.848, d], [0.143, 2.348, 3.791], ink, 0, [0, 0, 0.074 * s]);
        for (let j = 0; j < 10; j++) {
          f.block([s * 3.729, 5.81, d + (j - 4.5) * 0.343], [0.226, 2.165, 0.142], iron, 0, [
            0,
            0.43 * t,
            0,
          ]);
        }
        f.block([s * 3.705, 7.013, d], [0.248, 0.226, 3.884], zinc);
        f.block([s * 3.771, 4.779, d], [0.251, 0.314, 3.766], ink);
      }
      for (const x of [0, 1])
        f.pipe(
          [
            [s * 3.573, 3.91 - 0.275 * x, t * 1.848],
            [s * 3.841, 4.171 - 0.275 * x, t * 2.347],
            [s * 3.841, 4.171 - 0.275 * x, t * 12.463],
            [s * 3.586, 3.492 - 0.275 * x, t * 13.191],
          ],
          0.08,
          x ? steel : iron,
        );
      for (let i = 0; i < 5; i++)
        f.block(
          [s * 3.794, 4.024, t * (3.093 + i * 2.217)],
          [0.288, 0.671, 0.182],
          i === 0 || i === 4 ? saffron : steel,
        );
    }
  }
  return f.finish();
}

export function panels(yard: Yard, ends: Instance[], motors: Instance[]) {
  const near = { moving: true, range: 688, shadow: false };
  yard.add(cabFlank(), ends, { ...near, kind: 2224 });
  yard.add(powerFlank(), motors, { ...near, kind: 2225 });
}
