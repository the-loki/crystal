import { operation, schema as s } from "@crystal/agent";
import { pageCount } from "@crystal/pages";
import type { VirtualTexture } from "./index.ts";

export function virtualTextureOperations(texture: VirtualTexture, prefix = "texture") {
  const { maxLevel } = texture.stats();
  const page = s.integer({ minimum: 0, maximum: pageCount(maxLevel) - 1 });
  function command(name: string, summary: string, apply: () => void | Promise<void>) {
    return operation({
      id: `${prefix}.${name}`,
      permission: "write",
      summary,
      input: s.object({}),
      async run() {
        await apply();
        return texture.stats();
      },
    });
  }
  return [
    operation({
      id: `${prefix}.stats`,
      permission: "read",
      summary:
        "Inspect resident virtual texture tiles, transfers, feedback, failures and evictions",
      input: s.object({}),
      run: () => texture.stats(),
    }),
    operation({
      id: `${prefix}.probe`,
      permission: "debug",
      summary:
        "Resolve one normalized UV and detail level to the requested page and its current fallback",
      input: s.object({
        uv: s.vector(2, { minimum: 0, maximum: 1 }),
        level: s.integer({ minimum: 0, maximum: maxLevel }),
      }),
      run: ({ uv, level }) => texture.probe(uv[0], uv[1], level),
    }),
    operation({
      id: `${prefix}.request`,
      permission: "write",
      summary:
        "Replace tile demand in priority order until the next GPU feedback, bounded by available slots",
      input: s.object({ ids: s.array(page, { maxItems: 128 }) }),
      run({ ids }) {
        texture.request(ids);
        return texture.stats();
      },
    }),
    command("settle", "Finish current tile requests and upload available pages", () =>
      texture.settle(),
    ),
    command("retry", "Reschedule failed requests for visible tiles", () => texture.retry()),
    command("invalidate", "Cancel demand and remove all non-root pages", () =>
      texture.invalidate(),
    ),
  ];
}
