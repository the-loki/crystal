import { operation, schema as s } from "@crystal/agent";
import type { Vec3, Volumes } from "./index.ts";
import { influence } from "./shapes.ts";

function sample(zones: Volumes, position: Vec3, hdr: boolean) {
  const contributors = [];
  let total = 0;
  for (const row of zones.entries()) {
    const weight = influence(row, position);
    if (!weight) continue;
    total++;
    if (contributors.length < 64) contributors.push({ id: row.id, weight });
  }
  return { post: zones.sample(position, { hdr }).post, contributors, total };
}

export function volumeOperations(zones: Volumes) {
  return [
    operation({
      id: "volumes.stats",
      permission: "read",
      summary: "Read enabled volume, probe, overlap and budget counts",
      input: s.object({}),
      run: () => zones.stats(),
    }),
    operation({
      id: "volumes.list",
      permission: "debug",
      summary: "Inspect world-space shapes in blend order",
      input: s.object({
        after: s.optional(s.integer({ minimum: 0 })),
        limit: s.optional(s.integer({ minimum: 1, maximum: 128 })),
      }),
      run({ after = 0, limit = 32 }) {
        const rows = zones.entries();
        const items = rows
          .slice(after, after + limit)
          .map(({ id, shape, weight, priority, blendRadius }, i) => ({
            cursor: after + i + 1,
            id,
            shape,
            weight,
            priority,
            blendRadius,
          }));
        return { items, more: after + items.length < rows.length };
      },
    }),
    operation({
      id: "volumes.sample",
      permission: "debug",
      summary: "Sample post defaults and up to 64 influencing volumes at a world position",
      input: s.object({
        position: s.array(s.number(), { minItems: 3, maxItems: 3 }),
        hdr: s.optional(s.boolean()),
      }),
      run: ({ position: [x, y, z], hdr = true }) => sample(zones, [x, y, z], hdr),
    }),
  ];
}
