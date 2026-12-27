import { transform } from "@crystal/geometry";
import type { Batch, Instance, Vec3 } from "@crystal/renderer";
import { ResourceScope } from "@crystal/resources";
import { birds, featherLight } from "./birds.ts";
import { finish, hullFinish } from "./finish.ts";
import { navigable } from "./patrol.ts";
import { sea } from "./sea.ts";
import { type Port, station } from "./station.ts";
import { bed, type HeightAt, Wake } from "./water.ts";

export { lagoonColliders } from "./colliders.ts";
export { lagoonSite } from "./parts.ts";
export { boatAt, samplerHulls } from "./patrol.ts";
export const lagoonSurfaceWGSL = /* wgsl */ `
{
 let kind=materialVariant();
 ${featherLight}
 ${hullFinish}
 if(kind==1500u || kind==1511u) {
  ${sea}
  return s;
 }
 if(kind>=1501u && kind<=1510u) {
  ${finish}
  return s;
 }
}
`;

export interface Lagoon {
  readonly water: Batch;
  update(eye: Vec3, time: number, active: number, craft: Vec3, wind?: number): readonly Batch[];
  destroy(): void;
}

export function createLagoon(renderer: Port, heightAt: HeightAt): Lagoon {
  return ResourceScope.build((scope) => {
    const mesh = scope.own(renderer.createMesh(bed(heightAt)));
    const route = navigable(heightAt);
    const pbr = scope.own(renderer.createMaterial({ variant: route ? 1511 : 1500 }));
    const instance: Instance = { model: transform() };
    const ocean: Batch = { mesh, pbr, surface: "custom", castShadow: false, instances: [instance] };
    const batches = [ocean];
    const advance = station(renderer, scope, batches, route);
    const count = batches.length;
    const fly = birds(renderer, scope, heightAt);
    const wake = new Wake();
    let closed = false;
    scope.defer(() => {
      closed = true;
    });
    function update(eye: Vec3, time: number, active: number, craft: Vec3, wind = 0) {
      if (closed) throw Error("Lagoon released");
      if (
        !eye.every(Number.isFinite) ||
        !craft.every(Number.isFinite) ||
        !Number.isFinite(time) ||
        !(wind >= 0 && wind <= 1) ||
        !(active >= 0 && active <= 1)
      )
        throw RangeError("Invalid lagoon state");
      const [x, y, z] = craft;
      const { heading, strength } = wake.advance(craft, time, y < 26 && heightAt(x, z) < 0);
      instance.tint = [0.5 + x / 131072, 0.5 + z / 131072, strength];
      instance.roughness = heading;
      instance.metallic = wind;
      instance.parameter = active;
      advance(time, active);
      batches.length = count;
      fly(batches, eye, time, craft);
      return batches;
    }
    return { update, water: ocean };
  });
}
