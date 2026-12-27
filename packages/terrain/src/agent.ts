import { operation, schema as s } from "@crystal/agent";
import type { TerrainClipmap } from "./index.ts";
import type { TerrainShadows } from "./shadows.ts";

export function clipmapOperations(map: TerrainClipmap, prefix = "terrain") {
  return [
    operation({
      id: `${prefix}.stats`,
      permission: "read",
      summary: "Read terrain coverage, draw size, update count and buffer costs",
      input: s.object({}),
      run: () => map.stats(),
    }),
    operation({
      id: `${prefix}.ring`,
      permission: "debug",
      summary: "Inspect the world-space origin, pitch and extent of a terrain level",
      input: s.object({ level: s.integer({ minimum: 0 }) }),
      run: ({ level }) => map.ring(level),
    }),
    operation({
      id: `${prefix}.refresh`,
      permission: "write",
      summary: "Rebuild terrain vertices on the next render even if the camera is stationary",
      input: s.object({}),
      run: () => {
        map.invalidate();
        return { scheduled: true };
      },
    }),
  ];
}

export function terrainShadowOperations(map: TerrainShadows, prefix = "terrain.shadows") {
  return [
    operation({
      id: `${prefix}.stats`,
      permission: "read",
      summary: "Read static terrain shadow coverage, GPU builds, dirty tiles and allocation",
      input: s.object({}),
      run: () => map.stats(),
    }),
    operation({
      id: `${prefix}.tile`,
      permission: "debug",
      summary: "Inspect a row-major sun caster tile in world space",
      input: s.object({ index: s.integer({ minimum: 0 }) }),
      run: ({ index }) => map.tile(index),
    }),
    operation({
      id: `${prefix}.refresh`,
      permission: "write",
      summary: "Rebuild terrain casters overlapping optional [minX, minZ, maxX, maxZ] bounds",
      input: s.object({ bounds: s.optional(s.vector(4)) }),
      run: ({ bounds }) => {
        map.invalidate(bounds);
        return { dirty: map.stats().dirty };
      },
    }),
  ];
}
