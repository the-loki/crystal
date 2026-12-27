import { transform } from "@crystal/geometry";
import { railFrame, railLength } from "./line.ts";
import {
  amber,
  basalt,
  chalk,
  Frame,
  iron,
  oxblood,
  saffron,
  sides,
  steel,
  wine,
  zinc,
} from "./paint.ts";
import type { Yard } from "./yard.ts";

function repeat(offset: number, every: number) {
  const items = [];
  for (let d = offset; d <= railLength; d += every) {
    const { position, rotation } = railFrame(d);
    items.push({ model: transform(position, rotation) });
  }
  return items;
}

function tie() {
  const f = new Frame();
  f.block([0, -0.669, 0], [7.23, 0.433, 0.57], basalt);
  for (const side of sides) {
    f.block([2.25 * side, -0.403, 0], [1.243, 0.123, 0.665], steel);
    for (const clip of sides)
      f.block([(2.25 + 0.414 * clip) * side, -0.309, 0], [0.217, 0.119, 0.382], zinc);
  }
  return f.finish();
}

function service() {
  const f = new Frame();
  for (const side of sides) {
    const x = 7.228 * side;
    f.block([x, -0.167, -4], [0.264, 1.535, 0.417], iron);
    f.block([x, 0.53, 0], [0.151, 0.149, 7.743], zinc);
    f.block([x, -0.038, 0], [0.106, 0.098, 7.731], iron);
    f.block([x, -0.773, 0], [0.307, 0.308, 7.81], chalk);
    f.block([x, -0.814, -4], [0.506, 0.531, 0.533], steel);
    f.block([x, 0.521, -4], [0.302, 0.204, 0.53], saffron);
    f.block([4.15 * side, -0.727, 0], [0.623, 0.451, 7.927], steel);
    f.block([4.15 * side, -0.728, -4], [0.72, 0.486, 0.226], iron);
  }
  return f.finish();
}

function rib() {
  const f = new Frame();
  for (const side of sides) {
    f.beam([6.057 * side, -3.117, 0], [4.661 * side, -8.723, 0], 0.514, 0.67, oxblood);
    f.block([5.834 * side, -3.06, 0], [0.867, 0.672, 0.83], steel);
    f.block([4.514 * side, -8.463, 0], [0.911, 0.836, 0.912], wine);
    f.block([7.553 * side, -1.567, 0], [0.162, 1.49, 0.391], iron);
  }
  f.block([0, -8.537, 0], [8.937, 0.682, 0.713], steel);
  return f.finish();
}

export function walkway(site: Yard) {
  const clips = new Frame();
  for (const side of sides) {
    for (const offset of sides) {
      clips.drum([(2.25 + offset * 0.414) * side, -0.198, 0], 0.092, 0.113, zinc, 0.092, 6);
    }
    clips.block([side * 0.85, -0.392, 0], [0.231, 0.204, 0.272], iron);
    clips.block([side * 0.712, -0.313, 0], [0.188, 0.083, 0.215], saffron);
  }
  const ties = repeat(1.25, 2.5);
  site.add(clips.finish(), ties, { kind: 2201, range: 77, shadow: false });
  site.add(tie(), ties, { kind: 2201, range: 230, shadow: false });
  site.add(service(), repeat(4, 8), { kind: 2201, range: 416, shadow: false });
  site.add(rib(), repeat(8, 16), { kind: 2201, range: 896 });
  const f = new Frame();
  for (const side of sides) {
    f.block([7.26 * side, -0.92, 0], [0.758, 3.362, 0.814], steel);
    f.block([7.26 * side, 0.401, 0], [0.832, 0.832, 0.938], wine);
    f.block([7.26 * side, 0.593, 0], [0.873, 0.256, 0.983], amber);
    f.block([7.26 * side, -0.464, 0], [0.796, 0.474, 0.85], chalk);
  }
  site.add(f.finish(), repeat(32, 64), { kind: 2201, range: 1870, shadow: false });
}
