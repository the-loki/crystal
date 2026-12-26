import { transform, type Vec3 } from "@crystal/geometry";
import type { Instance } from "@crystal/renderer";
import { amber, ash, chalk, cold, Draft, iron, ochre, red, sides } from "./draft.ts";
import type { Yard } from "./yard.ts";

export const avenue = 2344;
export const streets: readonly Vec3[] = [
  [-850, 2262, 556],
  [-374, 2252, 567],
  [-153, 2222, 244],
  [146, 2153, 382],
  [676, 2314, 483],
  [902, 2207, 474],
  [10, 2455, 222],
  [379, 2444, 200],
];
const concrete = [0.253, 0.211, 0.159, 13 / 16] as const;
const pavement = [0.067, 0.063, 0.059, 14 / 16] as const;

function tiles() {
  const d = new Draft();
  d.block([-27, -0.54, -82], [1922, 1.28, 621], concrete);
  d.block([-1107, -0.51, -195], [238.1, 1.22, 559], concrete);
  d.block([-84, -0.273, 0], [2011, 0.993, 34.64], pavement);
  for (const [x, z, length] of streets) {
    d.block([x, -0.37, z - avenue], [18, 1.11, length], pavement);
    for (const e of sides) {
      const end = z + e * length * 0.5 - avenue;
      if (Math.abs(end) < 34) continue;
      const size = Math.abs(end) - 17.4;
      d.block([x, 0.207, end - e * size * 0.5], [0.27, 0.044, size], chalk);
      d.block([x, 0.211, e * 27.06], [15.36, 0.042, 0.65], chalk);
    }
  }
  for (let x = -1079; x < 915; x += 14) {
    d.block([x, 0.243, 0], [8.97, 0.067, 0.53], ochre);
    if (streets.some(([other]) => Math.abs(x - other) < 17)) continue;
    for (const s of sides) {
      d.block([x, 0.251, s * 15.31], [13.91, 0.095, 0.42], chalk);
      d.block([x, 0.46, s * 17.29], [13.96, 0.87, 1.16], x % 11 === 0 ? red : iron);
    }
  }
  return d.mesh();
}
function pylon() {
  const d = new Draft();
  d.block([0, 0.57, 0], [2.31, 3.62, 2.31], ash);
  d.drum([0, 10.45, 0], 0.379, 20.89, iron, 8);
  d.drum([0, 3.61, 0], 0.49, 2.49, ochre, 8);
  d.beam([0, 20.55, 0], [0, 22.89, 5.69], 0.42, iron);
  d.block([0, 22.94, 5.77], [2.46, 0.924, 3.03], ash);
  d.block([0, 22.38, 5.91], [2.19, 0.31, 2.75], cold);
  d.block([0, 20.53, -0.47], [0.94, 1.27, 1.03], amber);
  return d.mesh();
}
export function paving(yard: Yard) {
  const poles: Instance[] = [];
  for (let i = 0; i < 32; i++) {
    const x = -1064 + i * 63.18;
    if (streets.some(([other]) => Math.abs(x - other) < 16)) continue;
    for (const s of sides) {
      const pos = yard.ground(x, avenue + s * 19.78);
      yard.lamps.street(pos, s);
      poles.push({ model: transform(pos, [0, s < 0 ? 0 : Math.PI, 0]) });
    }
  }
  yard.add(tiles(), [{ model: transform(yard.ground(0, avenue)) }], { shadow: false });
  yard.add(pylon(), poles, { range: 2510 });
}
