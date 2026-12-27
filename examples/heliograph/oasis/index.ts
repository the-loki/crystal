import { transform } from "@crystal/geometry";
import type { Batch, Renderer, Vec3 } from "@crystal/renderer";
import { type Memory, ResourceScope } from "@crystal/resources";
import { waders } from "./birds.ts";
import { canopy } from "./canopy.ts";
import { fringe } from "./fringe.ts";
import { palmHulls } from "./grove.ts";
import { marsh } from "./marsh.ts";
import { lakes, type Wetland } from "./placement.ts";
import { springHulls } from "./springs.ts";
import { chimneys } from "./tufa.ts";
import { waterGeometry } from "./water.ts";
export function oasisColliders(wetland: Wetland) {
  return [...springHulls(wetland), ...palmHulls(wetland)];
}
export { oasisSurfaceWGSL } from "./surface.ts";

type Port = Pick<Renderer, "createMesh" | "createDynamicMesh" | "createMaterial">;
export function createOasis(renderer: Port, wetland: Wetland, memory?: Memory) {
  return ResourceScope.build((scope) => {
    const pbr = scope.own(renderer.createMaterial({ variant: 2500 }));
    const substrate = scope.own(renderer.createMaterial({ variant: 2501 }));
    const banks: Batch[] = [];
    const water = waterGeometry(wetland);
    const pools: Batch[] = water.map(({ mesh, index, shore }) => {
      const { name, salt } = lakes[index];
      banks.push({
        pbr: substrate,
        mesh: scope.own(renderer.createMesh(shore)),
        instances: [{ model: transform(), motionId: `oasis/${name}/shore` }],
        surface: "custom",
        castShadow: false,
        revision: 0,
      });
      return {
        pbr,
        mesh: scope.own(renderer.createMesh(mesh)),
        instances: [{ model: transform(), motionId: `oasis/${name}/water`, metallic: salt }],
        surface: "custom",
        castShadow: false,
      };
    });
    const stacks = chimneys(renderer, scope, wetland);
    const palms = canopy(renderer, scope, wetland, memory);
    const grass = marsh(renderer, scope, fringe(water), wetland, memory);
    const birds = waders(renderer, scope, wetland, memory);
    const batches: Batch[] = [];
    let active = true;
    scope.defer(() => {
      active = false;
    });
    function update(
      eye: Vec3,
      time: number,
      craft?: Vec3,
      wind = 0.34,
      darkness = 0,
    ): readonly Batch[] {
      if (!active) throw Error("Oasis released");
      if (
        !eye.every(Number.isFinite) ||
        !Number.isFinite(time + wind + darkness) ||
        (craft && !craft.every(Number.isFinite))
      )
        throw RangeError("Invalid Oasis frame");
      batches.length = 0;
      const speed = Math.max(0, Math.min(1, wind));
      grass(batches, eye, time, speed, craft);
      if (Math.hypot(eye[0] - 6630, eye[1] - 68, eye[2] - 11060) > 12900) return batches;
      batches.push(...banks, ...stacks);
      const breeze = Math.max(0.04, speed);
      for (const bank of banks) bank.instances[0].roughness = breeze;
      for (const pool of pools) pool.instances[0].roughness = breeze;
      batches.push(...pools);
      palms(batches, eye, time, speed);
      birds(batches, eye, time, craft);
      return batches;
    }
    return { update };
  });
}
