import { transform } from "@crystal/geometry";
import {
  amber,
  ceramic,
  coal,
  elevation,
  Frame,
  hub,
  iron,
  ivory,
  orange,
  polar,
  ramp,
  type Site,
  steel,
  tau,
  type Update,
  yaw,
} from "./frame.ts";
import { forks } from "./mount.ts";

function barrel() {
  const f = new Frame();
  f.hoop(117, 21, 0, 57, coal);
  f.hoop(109, 11, 4, 42, steel);
  f.hoop(132, 17, 25, 12, ceramic);
  f.hoop(151, 14, 25, 8, iron);
  f.hoop(155, 11, -26, 11, ivory);
  f.hoop(109, 2, 25, 2, amber);
  f.hoop(168, 5, -3, 45, ceramic);
  const count = 48;
  for (let j = 0; j < count; j++) {
    const a = (j * tau) / count;
    f.block(polar(153, a), [42, 7, 51], iron, 0, [0, 0, a]);
    f.block(polar(160, a, 31), [28, 17, 8], j % 12 < 2 ? orange : ivory, 1, [0, 0, a]);
    f.block(polar(121, a, 30), [15, 12, 4], steel, 0, [0, 0, a]);
    f.pipe([polar(159, a, 24), polar(160, a + tau / count, -25)], 2.5, steel);
  }
  return f.finish();
}
export function instrument(site: Site): Update {
  forks(site);
  const axis = transform(hub),
    row = site.add(barrel(), [axis]);
  let last = NaN;
  return (_, __, active) => {
    const pitch = -0.443 + (elevation + 0.443) * ramp(active, 0.11, 0.87);
    if (last === pitch) return;
    last = pitch;
    axis.set(transform(hub, [pitch, yaw, 0]));
    row.revision++;
  };
}
