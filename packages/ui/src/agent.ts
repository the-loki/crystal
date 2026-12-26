import { operation, schema as s } from "@crystal/agent";
import type { UI } from "./index.ts";

interface Controls {
  labels?: boolean;
  actions?: Readonly<Record<string, () => unknown>>;
}
export function uiOperations(ui: UI, { labels = false, actions = {} }: Controls = {}) {
  const allowed = new Map(Object.entries(actions));
  const operations = [
    operation({
      id: "ui.tree",
      permission: "read",
      summary: "List visible HUD nodes, parents, focus and available controls.",
      input: s.object({
        offset: s.optional(s.integer({ minimum: 0 })),
        limit: s.optional(s.integer({ minimum: 1, maximum: 64 })),
      }),
      run({ offset = 0, limit = 16 }) {
        const items = [];
        let index = 0;
        for (const { id, parent, label, ...node } of ui.entries()) {
          if (id.length > 128 || index++ < offset) continue;
          if (items.length === limit) return { items, nextOffset: offset + limit };
          items.push({
            id,
            ...(parent && parent.length <= 128 && { parent }),
            ...(labels && label && { label: label.slice(0, 128) }),
            ...node,
            activatable: allowed.has(id) && node.interactive && !node.disabled,
          });
        }
        return { items };
      },
    }),
  ];
  if (allowed.size)
    operations.push(
      operation({
        id: "ui.activate",
        permission: "write",
        summary: "Activate an enabled control exposed by the host using its visible ID.",
        input: s.object({ id: s.string({ minLength: 1, maxLength: 128 }) }),
        async run({ id }) {
          const action = allowed.get(id);
          if (!action || !ui.canActivate(id)) return { activated: false };
          const result = await action();
          return {
            activated:
              result !== false &&
              !(
                result &&
                typeof result === "object" &&
                "queued" in result &&
                result.queued === false
              ),
          };
        },
      }),
    );
  return operations;
}
