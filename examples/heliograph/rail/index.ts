import type { Vec3 } from "@crystal/renderer";
import { ResourceScope } from "@crystal/resources";
import type { HeightAt } from "../flight/terrain.ts";
import { beacon } from "./beacon.ts";
import { consist } from "./consist.ts";
import { exchange } from "./exchange.ts";
import { feed } from "./feed.ts";
import { gantries } from "./gantry.ts";
import { headframe } from "./headframe.ts";
import { horizon } from "./horizon.ts";
import { lights } from "./lights.ts";
import { railSites } from "./line.ts";
import { signals } from "./signals.ts";
import { platforms, terminal } from "./terminal.ts";
import { transfer } from "./transfer.ts";
import { viaduct } from "./viaduct.ts";
import { wings } from "./wing.ts";
import { type Factory, yard } from "./yard.ts";

export { railColliders } from "./collision.ts";
export { railSurfaceWGSL } from "./finish.ts";
export { railSites } from "./line.ts";
export { railTraffic, trainAt } from "./traffic.ts";

export function createRail(renderer: Factory, heightAt: HeightAt) {
  return ResourceScope.build((scope) => {
    const site = yard(scope, renderer, heightAt);
    let disposed = false;
    scope.defer(() => {
      disposed = true;
    });
    viaduct(site);
    const stations = railSites.map((station) => terminal(station, heightAt));
    const lamps = lights(stations);
    scope.defer(lamps.clear);
    const nearby = stations.map((port) => horizon(site, port));
    for (const [i, port] of stations.entries()) platforms(nearby[i], port);
    gantries(site, stations);
    const indicate = signals(site, stations);
    const hoist = headframe(nearby[0], stations[0]);
    feed(nearby[0], stations[0]);
    wings(nearby[1], stations[1]);
    const unload = exchange(nearby[1], stations[1]);
    const spin = beacon(nearby[1], stations[1]);
    const discharge = transfer(site, stations);
    const move = consist(site);
    function update(eye: Vec3, time: number, darkness: number) {
      if (disposed) throw Error("Railway released");
      if (
        !eye.every(Number.isFinite) ||
        !Number.isFinite(time) ||
        !(darkness >= 0 && darkness <= 1)
      )
        throw RangeError("Invalid railway observation");
      if (Math.hypot(eye[0] + 3108, eye[1] - 400, eye[2] + 6456) > 14600) {
        lamps.values().length = 0;
        return site.reset();
      }
      hoist(time);
      spin(time);
      const service = move(time, darkness, eye);
      discharge(service);
      indicate(service);
      unload(service.fill);
      lamps.update(eye, darkness, service);
      return site.select(eye);
    }
    return { update, lights: lamps.values, inspect: site.inspect };
  });
}
