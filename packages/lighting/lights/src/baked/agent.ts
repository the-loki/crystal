import { operation, schema as s } from "@crystal/agent";
import type { IrradianceBrick, IrradianceVolume } from "./volume.ts";

const position = s.vector(3, { minimum: -1e11, maximum: 1e11 });
const distance = s.number({ minimum: 0, maximum: 1e11 });
const id = s.string({ minLength: 1, maxLength: 128 });

export function irradianceOperations(
  volume: IrradianceVolume,
  prefix = "irradiance",
  sources?: ReadonlyMap<string, () => IrradianceBrick>,
) {
  const operations = [
    operation({
      id: `${prefix}.stats`,
      permission: "read",
      summary: "Inspect probe grid, occupied cells, fade distances and atlas budget",
      input: s.object({}),
      run: () => volume.inspect(),
    }),
    operation({
      id: `${prefix}.sample`,
      permission: "debug",
      summary: "Evaluate linear diffuse irradiance on the GPU at a world point and normal",
      input: s.object({ point: position, normal: position }),
      run: async ({ point, normal }) => ({ irradiance: await volume.sample(point, normal) }),
    }),
    operation({
      id: `${prefix}.configure`,
      permission: "write",
      summary: "Replace irradiance intensity and sampling bias along the surface normal",
      input: s.object({
        intensity: s.optional(s.number({ minimum: 0, maximum: 65504 })),
        normalBias: s.optional(distance),
      }),
      run(settings) {
        volume.configure(settings);
        return volume.inspect();
      },
    }),
  ];
  if (sources) {
    operations.push(
      operation({
        id: `${prefix}.sources`,
        permission: "read",
        summary: "List up to 20 approved lighting partitions from an offset",
        input: s.object({ offset: s.optional(s.integer({ minimum: 0 })) }),
        run({ offset = 0 }) {
          const ids: string[] = [];
          let i = 0;
          for (const key of sources.keys()) {
            if (i++ < offset) continue;
            ids.push(key);
            if (ids.length === 20) break;
          }
          return { ids, total: sources.size };
        },
      }),
      operation({
        id: `${prefix}.load`,
        permission: "write",
        summary: "Load or replace a named lighting partition with an optional fade distance",
        input: s.object({ id, fade: s.optional(distance) }),
        run({ id, fade }) {
          const bake = sources.get(id);
          if (!bake) throw Error("Unknown lighting partition");
          volume.load(id, bake(), fade);
          return volume.inspect();
        },
      }),
      operation({
        id: `${prefix}.unload`,
        permission: "write",
        summary: "Return an approved partition slot to the irradiance atlas",
        input: s.object({ id }),
        run({ id }) {
          if (!sources.has(id)) throw Error("Unknown lighting partition");
          return { removed: volume.unload(id) };
        },
      }),
    );
  }
  return operations;
}
