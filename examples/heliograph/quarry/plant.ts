import { transform } from "@crystal/geometry";
import { district, type Pad } from "./district.ts";
import { cooler, silo, stack } from "./refining.ts";
import { crusher, hall, workshops } from "./works.ts";
import type { Yard } from "./yard.ts";

export const facilities = { cooler, silo, stack, hall, crusher };

function buildings(yard: Yard, draw: typeof hall, lots: Pad[]) {
  const { base, detail, size } = draw();
  const instances = lots.map(([x, z, w, h, d], index) => ({
    model: transform(
      yard.ground(x, z),
      [0, index % 2 ? Math.PI : 0, 0],
      [w / size[0], h / size[1], d / size[2]],
    ),
  }));
  yard.add(base, instances);
  yard.add(detail, instances, { range: 2380 });
}
export function plant(yard: Yard) {
  for (const name of Object.keys(facilities) as (keyof typeof facilities)[]) {
    if (name !== "hall") buildings(yard, facilities[name], district[name]);
  }
  for (const draw of new Set(district.hall.map(workshops)))
    buildings(
      yard,
      draw,
      district.hall.filter((pad) => workshops(pad) === draw),
    );
}
