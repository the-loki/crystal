import type { Batch, Renderer, Vec3 } from "@crystal/renderer";
import { ResourceScope } from "@crystal/resources";
import { conveyors } from "./conveyor.ts";
import { excavators } from "./excavator.ts";
import { haulRoad } from "./road.ts";
import { shaft } from "./shaft.ts";
import { shoulders } from "./shoulder.ts";
import { survey } from "./survey.ts";
import { fleet } from "./trucks.ts";
import { Yard } from "./yard.ts";

export { quarrySurfaceWGSL } from "./finish.ts";
export { quarryHeight, quarrySite } from "./terrain.ts";

export function createQuarry(
  renderer: Pick<Renderer, "createMesh" | "createMaterial">,
  heightAt: (x: number, z: number) => number,
) {
  return ResourceScope.build((scope) => {
    const yard = new Yard(renderer, heightAt, scope);
    const dig = excavators(yard);
    const path = haulRoad(yard);
    shoulders(yard, path);
    const register = survey(yard);
    const hoist = shaft(yard);
    conveyors(yard);
    const drive = fleet(yard, path);
    function update(eye: Vec3, time: number, active: number): readonly Batch[] {
      if (!eye.every(Number.isFinite) || !Number.isFinite(time) || !Number.isFinite(active))
        throw RangeError("Invalid quarry controls");
      register(time, active);
      hoist(time);
      dig(time);
      drive(time);
      return yard.visible(eye);
    }
    return { update, inspect: () => yard.inspect() };
  });
}
