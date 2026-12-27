import type { Batch, Renderer, Vec3 } from "@crystal/renderer";
import { type Memory, ResourceScope } from "@crystal/resources";
import { cascadeColliders, cascadeSurfaceWGSL, createCascade } from "./cascade/index.ts";
import { createErg, ergColliders, ergSurfaceWGSL } from "./erg/index.ts";
import type { HeightAt } from "./flight/terrain.ts";
import { createGorge, gorgeColliders, gorgeSurfaceWGSL } from "./gorge/index.ts";
import { createLagoon, lagoonColliders, lagoonSurfaceWGSL } from "./lagoon/index.ts";
import { createOasis, oasisColliders, oasisSurfaceWGSL } from "./oasis/index.ts";
import type { Wetland } from "./oasis/placement.ts";
import { createPort, portColliders, portSurfaceWGSL } from "./port/index.ts";
import { createQuarry, quarryColliders, quarrySurfaceWGSL } from "./quarry/index.ts";
import { createRail, railColliders, railSurfaceWGSL } from "./rail/index.ts";
import { createRelic, relicColliders, relicSurfaceWGSL } from "./relic/index.ts";
import { createRidge, ridgeColliders, ridgeSurfaceWGSL } from "./ridge/index.ts";
import { createSolar, solarColliders, solarSurfaceWGSL } from "./solar/index.ts";
import type { itinerary } from "./survey/route.ts";
import { allowsRock } from "./terrain/rocks.ts";
import { sandstoneHulls, shoals } from "./terrain/sandstone.ts";
import { createTraffic, trafficColliders, trafficSurfaceWGSL } from "./traffic/index.ts";
export const stationMaterials = [
  quarrySurfaceWGSL,
  lagoonSurfaceWGSL,
  ergSurfaceWGSL,
  solarSurfaceWGSL,
  ridgeSurfaceWGSL,
  gorgeSurfaceWGSL,
  portSurfaceWGSL,
  trafficSurfaceWGSL,
  relicSurfaceWGSL,
  railSurfaceWGSL,
  cascadeSurfaceWGSL,
  oasisSurfaceWGSL,
];
export type Readings = Partial<Record<(typeof itinerary)[number]["key"], number>>;
export function stationHulls(heightAt: HeightAt, wetland?: Wetland) {
  return [
    ...sandstoneHulls(heightAt),
    ...quarryColliders(),
    ...lagoonColliders(),
    ...ergColliders(),
    ...solarColliders(),
    ...ridgeColliders(),
    ...gorgeColliders(),
    ...portColliders(),
    ...trafficColliders(heightAt),
    ...relicColliders(heightAt),
    ...railColliders(heightAt),
    ...cascadeColliders(heightAt),
    ...(wetland ? oasisColliders(wetland) : []),
  ];
}
interface Activity {
  wind?: number;
  eye: Vec3;
  time: number;
  active: number;
  eclipse: number;
  darkness?: number;
  craft: Vec3;
  throttle: number;
  readings: Readings;
}
export function createStations(renderer: Renderer, wetland: Wetland, memory: Memory) {
  const { terrain: heightAt } = wetland;
  return ResourceScope.build((scope) => {
    const lagoon = scope.own(createLagoon(renderer, shoals(heightAt)));
    const solar = scope.own(createSolar(renderer, heightAt));
    const quarry = scope.own(createQuarry(renderer, heightAt));
    const port = scope.own(createPort(renderer, heightAt));
    const gorge = scope.own(createGorge(renderer, heightAt));
    const traffic = scope.own(createTraffic(renderer, heightAt, allowsRock));
    const erg = scope.own(createErg(renderer, heightAt));
    const relic = scope.own(createRelic(renderer, heightAt));
    const rail = scope.own(createRail(renderer, heightAt));
    const cascade = scope.own(createCascade(renderer, heightAt, memory));
    const ridge = scope.own(createRidge(renderer, heightAt));
    const oasis = scope.own(createOasis(renderer, wetland, memory));
    let visible: Record<string, readonly Batch[]> = {};
    function inspect() {
      return Object.fromEntries(
        Object.entries(visible).map(([name, rows]) => [
          name,
          {
            batches: rows.length,
            instances: rows.reduce((n, row) => n + row.instances.length, 0),
          },
        ]),
      );
    }
    function update({
      eye,
      time,
      active,
      craft,
      throttle,
      eclipse,
      darkness = eclipse,
      readings,
      wind = 0.34,
    }: Activity) {
      visible = {
        solar: solar.update(eye, time, readings.solar ?? active, eclipse, darkness),
        quarry: quarry.update(eye, time, readings.quarry ?? active),
        lagoon: lagoon.update(eye, time, readings.lagoon ?? active, craft, wind),
        cascade: cascade.update(eye, time, craft),
        oasis: oasis.update(eye, time, craft, wind, darkness),
        rail: rail.update(eye, time, darkness),
        gorge: gorge.update(eye, time, readings.gorge ?? active, craft),
        relic: relic.update(eye, time, active, craft, darkness, wind),
        traffic: traffic.update(eye, time, active, craft, darkness),
        erg: erg.update(eye, time, readings.erg ?? active, craft, darkness),
        port: port.update(eye, time, active, craft, throttle, darkness),
        ridge: ridge.update(eye, time, readings.ridge ?? active, craft, darkness),
      };
      return Object.values(visible).flat();
    }
    function lights() {
      return [
        ...solar.lights(),
        ...quarry.lights(),
        ...ridge.lights(),
        ...gorge.lights(),
        ...port.lights(),
        ...erg.lights(),
        ...traffic.lights(),
        ...relic.lights(),
        ...rail.lights(),
      ];
    }
    return { update, inspect, lights, water: lagoon.water };
  });
}
