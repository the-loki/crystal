import { operation, schema as s } from "@crystal/agent";
import type { openBlocks } from "./archive/blocks.ts";
import type { GeometryStream } from "./geometry/stream.ts";
import type { TerrainClipmap } from "./terrain/clipmap.ts";
import type { TerrainShadows } from "./terrain/shadows.ts";
import type { VirtualMesh } from "./virtual/index.ts";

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

export function geometryOperations(stream: GeometryStream, prefix = "geometry") {
  return [
    operation({
      id: `${prefix}.stats`,
      permission: "read",
      summary: "Inspect geometry selection, triangle counts, load failures and budgets",
      input: s.object({}),
      run: () => stream.stats(),
    }),
    operation({
      id: `${prefix}.page`,
      permission: "debug",
      summary: "Inspect one resident cluster and its children by ID",
      input: s.object({ id: s.string({ minLength: 1, maxLength: 256 }) }),
      run: ({ id }) => stream.page(id),
    }),
    operation({
      id: `${prefix}.limits`,
      permission: "write",
      summary: "Change geometry byte and concurrent loading limits for the next update",
      input: s.object({
        maxBytes: s.optional(s.integer({ minimum: 1, maximum: Number.MAX_SAFE_INTEGER })),
        maxLoads: s.optional(s.integer({ minimum: 1, maximum: 256 })),
      }),
      run: (settings) => {
        stream.setLimits(settings);
        return { scheduled: true };
      },
    }),
    operation({
      id: `${prefix}.retry`,
      permission: "write",
      summary: "Clear failed page requests to retry them in the next selection",
      input: s.object({}),
      run: () => {
        stream.retry();
        return { scheduled: true };
      },
    }),
  ];
}

export function virtualMeshOperations(
  parts: readonly VirtualMesh[],
  prefix = "geometry",
  { archive, reset }: { archive?: Awaited<ReturnType<typeof openBlocks>>; reset?: () => void } = {},
) {
  const id = s.integer({ minimum: 0, maximum: 0x7fffffff });
  const threshold = s.optional(s.number({ minimum: 0.01, maximum: 65536 }));
  return [
    operation({
      id: `${prefix}.stats`,
      permission: "read",
      summary: "Read submitted camera and shadow counts, page residency, heap and download costs",
      input: s.object({}),
      run: async () => ({
        parts: await Promise.all(parts.map((mesh) => mesh.collect())),
        ...(archive ? { io: archive.stats() } : {}),
      }),
    }),
    operation({
      id: `${prefix}.page`,
      permission: "debug",
      summary:
        "Inspect a cluster, its screen demand and its camera and light selections by part and page",
      input: s.object({ part: id, id }),
      run: async ({ part, id }) => {
        const mesh = parts[part];
        if (!mesh) throw RangeError("Unknown mesh part");
        await mesh.collect();
        return mesh.page(id);
      },
    }),
    operation({
      id: `${prefix}.set`,
      permission: "write",
      summary: "Choose pixel error targets and visualize geometry pages, meshlets or residency",
      input: s.object({
        display: s.optional(s.enum(["shaded", "pages", "meshlets", "residency"])),
        errorPixels: threshold,
        shadowErrorPixels: threshold,
      }),
      run: (settings) => {
        for (const part of parts) part.configure(settings);
        reset?.();
        return { configured: parts.length };
      },
    }),
    operation({
      id: `${prefix}.settle`,
      permission: "write",
      summary: "Wait for submitted page requests before drawing the next frame",
      input: s.object({}),
      run: async () => {
        await Promise.all(parts.map((part) => part.idle()));
        await archive?.idle();
        return { settled: parts.length };
      },
    }),
    operation({
      id: `${prefix}.trim`,
      permission: "write",
      summary: "Reclaim unrequested geometry slots and release idle decoded blocks",
      input: s.object({}),
      run: () => {
        for (const mesh of parts) mesh.trim();
        archive?.trim();
        return { trimmed: parts.length };
      },
    }),
    operation({
      id: `${prefix}.retry`,
      permission: "write",
      summary: "Retry failed sibling reads against current demand",
      input: s.object({}),
      run: () => {
        for (const mesh of parts) mesh.retry();
        return { scheduled: parts.length };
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
