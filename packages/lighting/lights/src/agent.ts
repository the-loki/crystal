import { operation, schema as s } from "@crystal/agent";
import type { Optional } from "@crystal/core";
import type { ForwardPlus, Light } from "./index.ts";

const point = {
  position: s.vector(3, { minimum: -1e8, maximum: 1e8 }),
  color: s.vector(3, { minimum: 0, maximum: 65504 }),
  radius: s.number({ minimum: 1e-5, maximum: 1e7 }),
  intensity: s.number({ minimum: 0, maximum: 1e9 }),
};
const cone = s.number({ minimum: 0, maximum: Math.PI / 2 });
const light = s.anyOf([
  s.object({ type: s.enum(["point"]), ...point }),
  s.object({
    type: s.enum(["spot"]),
    ...point,
    direction: s.vector(3),
    innerAngle: cone,
    outerAngle: cone,
  }),
]);

export function lightOperations(
  lights: ForwardPlus,
  prefix = "lights",
  apply?: (override: Optional<Light[]>) => void,
) {
  const ops = [
    operation({
      id: `${prefix}.list`,
      permission: "read",
      summary: "Inspect a page of the current point and spot lights in world coordinates",
      input: s.object({
        offset: s.optional(s.integer({ minimum: 0 })),
        limit: s.optional(s.integer({ minimum: 1, maximum: 64 })),
      }),
      run({ offset = 0, limit = 16 }) {
        return { total: lights.count, offset, items: lights.list(offset, limit) };
      },
    }),
    operation({
      id: `${prefix}.grid`,
      permission: "debug",
      summary: "Read GPU tile counts and overflow from the last shaded view",
      input: s.object({}),
      run: () => lights.readStats(),
    }),
  ];
  if (apply)
    ops.push(
      operation({
        id: `${prefix}.set`,
        permission: "write",
        summary:
          "Replace local lights for later draws, use an empty list for darkness or {} to restore the scene",
        input: s.object({ lights: s.optional(s.array(light, { maxItems: 64 })) }),
        run(input) {
          const items = input.lights ? lights.validate(input.lights) : undefined;
          apply(items);
          return { scheduled: true, override: !!items, count: items?.length ?? 0 };
        },
      }),
    );
  return ops;
}
