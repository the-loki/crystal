import type { GPUFrame } from "@crystal/gpu";
import { type Renderer, type SurfaceProgram, type Vec3, worldNoiseWGSL } from "@crystal/renderer";
import { type Memory, ResourceScope } from "@crystal/resources";
import type { Library } from "@crystal/scenery";
import { withPackedBytes } from "@crystal/streaming";
import { createClipmap, heightmap } from "@crystal/terrain";
import { clipmapOperations, terrainShadowOperations } from "@crystal/terrain/agent";
import { createTerrainShadows } from "@crystal/terrain/shadows";
import { decodeRelief } from "./codec.ts";
import { terrainBody, terrainFunctions } from "./earth.ts";
import { plateau, side } from "./layout.ts";
import { formations } from "./sandstone.ts";
import { survey } from "./survey.ts";

async function loadHeight(memory: Memory, scope: ResourceScope) {
  const cpu = memory.reserve("Basin elevations", { ram: side * side * 4 });
  scope.defer(() => cpu.release());
  const url = new URL("./assets/basin.bin.gz", document.baseURI);
  return withPackedBytes({ ...survey, url }, memory, (bytes) => {
    const row = memory.reserve("Elevation predictor", { ram: side * 2 });
    try {
      return heightmap({ ...plateau, values: decodeRelief(bytes, side) });
    } finally {
      row.release();
    }
  });
}

const earth: SurfaceProgram = () => ({
  functions: worldNoiseWGSL + terrainFunctions,
  body: terrainBody,
});

export function createGround(device: GPUDevice, renderer: Renderer, memory: Memory, art: Library) {
  return ResourceScope.load(async (scope) => {
    const grid = await loadHeight(memory, scope);
    const field = scope.own(grid.upload(device, memory));
    const material = (variant: number) =>
      scope.own(
        renderer.createMaterial({
          variant,
          surfaceWGSL: earth,
          sampler: art.sampler,
          ormMap: art.map("beds"),
          normalMap: art.map("ground-relief"),
          normalScale: 0,
        }),
      );
    const pbr = material(1100);
    const sandstone = material(1103);
    const fins = formations(grid.heightAt).map(({ mesh, instances }) => ({
      mesh: scope.own(renderer.createMesh(mesh)),
      instances,
      pbr: sandstone,
      albedoMap: art.map("ground-base"),
      surface: "custom" as const,
      occluder: true,
      revision: 0,
    }));
    const map = scope.own(
      createClipmap(device, renderer, {
        field,
        memory,
        segments: 256,
        spacing: 2,
        levels: 9,
        batch: { surface: "custom", castShadow: false, pbr, albedoMap: art.map("ground-base") },
      }),
    );
    const range = scope.own(createTerrainShadows(device, renderer, { field, memory, inset: 14 }));
    const pit = scope.own(
      createTerrainShadows(device, renderer, {
        field,
        memory,
        tiles: 4,
        segments: 128,
        spacing: 8,
        inset: 1.5,
        origin: [-10672, -7400],
      }),
    );
    const operations = [
      ...clipmapOperations(map),
      ...terrainShadowOperations(range),
      ...terrainShadowOperations(pit, "terrain.pit"),
    ];
    function update({ encoder }: GPUFrame, eye: Vec3) {
      return [
        ...map.update(encoder, eye),
        ...range.update(encoder),
        ...pit.update(encoder),
        ...fins,
      ];
    }
    return { operations, update, map, heightAt: grid.heightAt };
  });
}
