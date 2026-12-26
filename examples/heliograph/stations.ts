import type { Renderer, Vec3 } from "@crystal/renderer";
import { ResourceScope } from "@crystal/resources";
import type { HeightAt } from "./flight/terrain.ts";
import { createLagoon, lagoonColliders, lagoonSurfaceWGSL } from "./lagoon/index.ts";
import { createQuarry, quarryColliders, quarrySurfaceWGSL } from "./quarry/index.ts";
import { createRidge, ridgeColliders, ridgeSurfaceWGSL } from "./ridge/index.ts";
import { createSolar, solarColliders, solarSurfaceWGSL } from "./solar/index.ts";

export const stationMaterials = [
  quarrySurfaceWGSL,
  lagoonSurfaceWGSL,
  solarSurfaceWGSL,
  ridgeSurfaceWGSL,
];
export type Readings = Partial<Record<"lagoon" | "quarry" | "solar" | "ridge", number>>;
export function stationHulls() {
  return [...quarryColliders(), ...lagoonColliders(), ...solarColliders(), ...ridgeColliders()];
}
interface Activity {
  eye: Vec3;
  time: number;
  active: number;
  eclipse: number;
  craft: Vec3;
  readings: Readings;
}
export function createStations(renderer: Renderer, heightAt: HeightAt) {
  return ResourceScope.build((scope) => {
    const lagoon = scope.own(createLagoon(renderer, heightAt));
    const solar = scope.own(createSolar(renderer, heightAt));
    const quarry = scope.own(createQuarry(renderer, heightAt));
    const ridge = scope.own(createRidge(renderer, heightAt));
    function update({ eye, time, active, craft, eclipse, readings }: Activity) {
      return [
        ...solar.update(eye, time, readings.solar ?? active, eclipse),
        ...quarry.update(eye, time, readings.quarry ?? active),
        ...lagoon.update(eye, time, readings.lagoon ?? active, craft),
        ...ridge.update(eye, time, readings.ridge ?? active, craft, eclipse),
      ];
    }
    function lights() {
      return [...solar.lights(), ...quarry.lights(), ...ridge.lights()];
    }
    return { update, lights };
  });
}
