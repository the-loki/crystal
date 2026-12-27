import { authorized, type Operation, type Permission } from "./catalog.ts";
import type { McpAgent } from "./mcp.ts";
import { failure, success } from "./result.ts";

export function restrict(agent: McpAgent, grants: readonly Permission[]): McpAgent {
  const allowed = new Set(grants);
  const permitted = (entry: Pick<Operation, "permission" | "requires">) =>
    authorized(allowed, entry);
  async function describe(id: string) {
    const result = await agent.describe(id);
    if (!result.ok) return result;
    return permitted(result.value) ? result : failure("NOT_FOUND", "Operation unavailable.");
  }
  async function invoke(id: string, args?: unknown, revision?: number) {
    const detail = await describe(id);
    if (!detail.ok) return detail;
    if (revision !== undefined && revision !== detail.value.revision)
      return failure("STALE_REVISION", "Describe this operation again.");
    // The page may replace a module while the bridge is checking its permission.
    return agent.invoke(id, args, detail.value.revision);
  }
  async function search(input: Parameters<McpAgent["search"]>[0] = {}) {
    const limit = input.limit ?? 10;
    const items: Pick<Operation, "id" | "summary" | "permission" | "requires">[] = [];
    let options = input;
    while (true) {
      const result = await agent.search(options);
      if (!result.ok) return result;
      const { revision, nextCursor } = result.value;
      const visible = result.value.items.filter(permitted);
      // A page of hidden operations must not leave an empty final page.
      if (items.length === limit && visible.length)
        return success({ revision, items, nextCursor: options.cursor });
      items.push(...visible);
      if (!nextCursor) return success({ revision, items });
      options = { ...input, cursor: nextCursor, limit: limit - items.length || 50 };
    }
  }
  return { search, describe, invoke };
}
