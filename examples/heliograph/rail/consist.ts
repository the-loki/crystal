import { transform, type Vec3 } from "@crystal/geometry";
import { cabin } from "./cab.ts";
import { chassis, dynamo, hopper, locomotive, tanker } from "./carbody.ts";
import { cooling } from "./cooling.ts";
import { freight } from "./freight.ts";
import { panels } from "./panels.ts";
import { rolling } from "./rolling.ts";
import { carPose, cars, type Kind, run } from "./traffic.ts";
import { water } from "./water.ts";
import type { Yard } from "./yard.ts";

export function consist(yard: Yard) {
  const bodies = cars.map(() => ({ model: transform() }));
  const all = (kind: Kind) => bodies.filter((_, i) => cars[i] === kind);
  const opts = { moving: true, range: 10300 };
  const ends = all("cab");
  const lamps = cabin(yard, ends);
  yard.add(locomotive(), ends, { ...opts, kind: 2210 });
  const motors = all("power");
  const fans = cooling(yard, ends, motors);
  panels(yard, ends, motors);
  yard.add(dynamo(), motors, { ...opts, kind: 2211 });
  const bins = all("ore");
  const ore = freight(yard, bins);
  yard.add(hopper(), bins, { ...opts, kind: 2212 });
  const tanks = all("tank");
  water(yard, tanks);
  yard.add(tanker(), tanks, { ...opts, kind: 2213 });
  yard.add(chassis(), bodies, { ...opts, kind: 2214 });
  const bogies = rolling(yard, bodies);
  return (time: number, darkness: number, eye: Vec3) => {
    const service = run(time);
    const { head, eastbound, fill } = service;
    lamps(eastbound, darkness);
    bogies(head, eye);
    for (const [index, body] of bodies.entries()) {
      const { position, rotation } = carPose(head, index);
      body.model.set(transform(position, rotation));
    }
    fans(time, head);
    ore(fill);
    return service;
  };
}
