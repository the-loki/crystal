import type { Batch, Vec3 } from "@crystal/renderer";
import { ResourceScope } from "@crystal/resources";
import { ramp } from "../solar/frame.ts";
import { beacons } from "./beacon.ts";
import { crane } from "./crane.ts";
import { deck } from "./deck.ts";
import { depot } from "./depot.ts";
import { exhaust } from "./exhaust.ts";
import { cargo } from "./freight.ts";
import { hangar } from "./hangar.ts";
import { lighting } from "./lamps.ts";
import { loft } from "./loft.ts";
import { runway } from "./runway.ts";
import { service } from "./service.ts";
import { type Factory, type Height, portSite, site } from "./site.ts";
import { trafficControl } from "./tower.ts";
import { drivers } from "./tug.ts";
import { wind } from "./wind.ts";

export { type PortCollider, portColliders } from "./collision.ts";
export { portSurfaceWGSL } from "./finish.ts";
export { portSite } from "./site.ts";

export function createPort(renderer: Factory, heightAt: Height) {
  return ResourceScope.build((scope) => {
    const port = site(scope, renderer, heightAt);
    deck(port);
    depot(port);
    const open = hangar(port);
    const raise = loft(port);
    const flow = wind(port);
    beacons(port);
    const drive = drivers(port);
    const lights = scope.own(lighting());
    runway(port);
    cargo(port);
    const hoist = crane(port);
    const sweep = trafficControl(port);
    const retract = service(port);
    const deflect = exhaust(port);
    function update(
      eye: Vec3,
      time: number,
      active: number,
      craft: Vec3,
      throttle: number,
      eclipse = 0,
    ): readonly Batch[] {
      if (
        !eye.every(Number.isFinite) ||
        !craft.every(Number.isFinite) ||
        !Number.isFinite(time + active + throttle + eclipse)
      )
        throw RangeError("Invalid port controls");
      const d = Math.hypot(eye[0] - portSite[0], eye[1] - portSite[1], eye[2] - portSite[2]);
      const batches = port.visible(d);
      lights.update(d, eclipse);
      if (!batches.length) return batches;
      const distance = Math.hypot(
        craft[0] - portSite[0],
        craft[1] - portSite[1],
        craft[2] - portSite[2],
      );
      const thrust = ramp(throttle, 0.07, 0.73) * (1 - ramp(distance, 4.6, 19.4));
      deflect(thrust, active);
      retract(distance, throttle);
      sweep(time);
      drive(time);
      flow(time);
      open(...craft, active);
      raise(...craft, active);
      hoist(time);
      return batches;
    }
    return { update, lights: lights.values, inspect: port.inspect };
  });
}
