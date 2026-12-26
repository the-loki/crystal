import type { Batch, Vec3 } from "@crystal/renderer";
import { ResourceScope } from "@crystal/resources";
import type { HeightAt } from "../flight/terrain.ts";
import { cantilever } from "./cantilever.ts";
import { carrier } from "./carrier.ts";
import { docks } from "./docks.ts";
import { kites } from "./kites.ts";
import { lights } from "./lights.ts";
import { loom } from "./loom.ts";
import { nacelles } from "./nacelle.ts";
import { pedestal } from "./pedestal.ts";
import { relics } from "./relics.ts";
import { rotor } from "./rotor.ts";
import { skiffs } from "./skiffs.ts";
import { ergSite, type Factory, horizon, stationRange, yard } from "./yard.ts";

export { ergColliders } from "./collision.ts";
export { ergSurfaceWGSL } from "./finish.ts";
export { ergSite };

export function createErg(renderer: Factory, heightAt: HeightAt) {
  return ResourceScope.build((scope) => {
    const site = yard(scope, renderer, heightAt);
    let released = false;
    scope.defer(() => {
      released = true;
    });
    const approach = cantilever(site);
    pedestal(site);
    docks(site);
    relics(site);
    const vent = nacelles(site);
    const lamps = scope.own(lights());
    const ring = loom(site);
    const spin = rotor(site);
    const walk = carrier(site);
    const skim = skiffs(site);
    const fly = kites(site);
    function update(
      eye: Vec3,
      time: number,
      active: number,
      craft: Vec3,
      eclipse: number,
    ): readonly Batch[] {
      if (released) throw Error("Erg released");
      if (
        !eye.every(Number.isFinite) ||
        !craft.every(Number.isFinite) ||
        !Number.isFinite(time) ||
        !(active >= 0 && active <= 1) ||
        !(eclipse >= 0 && eclipse <= 1)
      )
        throw RangeError("Invalid erg controls");
      const d = Math.hypot(eye[0] - ergSite[0], eye[1] - ergSite[1], eye[2] - ergSite[2]);
      if (d < stationRange) {
        approach(craft, active);
        vent(time, active);
      }
      lamps.update(d, active, eclipse);
      if (d < 9200) walk(time, eye);
      if (d < 4600) fly(time);
      if (d < 7220) skim(eye, time);
      if (d < 9000) ring(time, active);
      if (d < horizon) spin(time, active);
      return site.select(eye, d);
    }
    return { update, inspect: site.inspect, lights: lamps.values };
  });
}
