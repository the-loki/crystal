import type { Renderer, Vec3 } from "@crystal/renderer";
import { ResourceScope } from "@crystal/resources";
import type { HeightAt } from "./flight/terrain.ts";
import { createGorge, gorgeColliders, gorgeSurfaceWGSL } from "./gorge/index.ts";
import { createLagoon, lagoonColliders, lagoonSurfaceWGSL } from "./lagoon/index.ts";
import { createPort, portColliders, portSurfaceWGSL } from "./port/index.ts";
import { createQuarry, quarryColliders, quarrySurfaceWGSL } from "./quarry/index.ts";
import { createRidge, ridgeColliders, ridgeSurfaceWGSL } from "./ridge/index.ts";
import { createSolar, solarColliders, solarSurfaceWGSL } from "./solar/index.ts";
import { allowsRock } from "./terrain/rocks.ts";
import { createTraffic, trafficColliders, trafficSurfaceWGSL } from "./traffic/index.ts";
export const stationMaterials = [
  quarrySurfaceWGSL,
  lagoonSurfaceWGSL,
  solarSurfaceWGSL,
  ridgeSurfaceWGSL,
  gorgeSurfaceWGSL,
  portSurfaceWGSL,
  trafficSurfaceWGSL,
];
export type Readings = Partial<Record<"lagoon" | "quarry" | "solar" | "ridge" | "gorge", number>>;
export function stationHulls(heightAt: HeightAt) {
  return [
    ...quarryColliders(),
    ...lagoonColliders(),
    ...solarColliders(),
    ...ridgeColliders(),
    ...gorgeColliders(),
    ...portColliders(),
    ...trafficColliders(heightAt),
  ];
}
interface Activity {
  eye: Vec3;
  time: number;
  active: number;
  eclipse: number;
  craft: Vec3;
  throttle: number;
  readings: Readings;
}
export function createStations(renderer: Renderer, heightAt: HeightAt) {
  return ResourceScope.build((scope) => {
    const lagoon = scope.own(createLagoon(renderer, heightAt));
    const solar = scope.own(createSolar(renderer, heightAt));
    const quarry = scope.own(createQuarry(renderer, heightAt));
    const port = scope.own(createPort(renderer, heightAt));
    const gorge = scope.own(createGorge(renderer, heightAt));
    const traffic = scope.own(createTraffic(renderer, heightAt, allowsRock));
    const ridge = scope.own(createRidge(renderer, heightAt));
    function update({ eye, time, active, craft, throttle, eclipse, readings }: Activity) {
      return [
        ...solar.update(eye, time, readings.solar ?? active, eclipse),
        ...quarry.update(eye, time, readings.quarry ?? active),
        ...lagoon.update(eye, time, readings.lagoon ?? active, craft),
        ...gorge.update(eye, time, readings.gorge ?? active, craft),
        ...traffic.update(eye, time, active, craft, eclipse),
        ...port.update(eye, time, active, craft, throttle, eclipse),
        ...ridge.update(eye, time, readings.ridge ?? active, craft, eclipse),
      ];
    }
    function lights() {
      return [
        ...solar.lights(),
        ...quarry.lights(),
        ...ridge.lights(),
        ...gorge.lights(),
        ...port.lights(),
        ...traffic.lights(),
      ];
    }
    return { update, lights, water: lagoon.water };
  });
}
