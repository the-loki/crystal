import { operation, schema as s } from "@crystal/agent";
import type { RenderGraph } from "./variants.ts";

export function graphOperations<T>(graph: RenderGraph<T>, prefix = "graph") {
  const { choices } = graph.inspect();
  const selection = s.object(
    Object.fromEntries(
      Object.entries(choices).map(([key, values]) => [key, s.optional(s.enum(values))]),
    ),
  );
  const operations = [
    operation({
      id: `${prefix}.stats`,
      permission: "read",
      summary: "Read graph revision, exposed settings and the current pass order",
      input: s.object({}),
      run: () => graph.inspect(),
    }),
    operation({
      id: `${prefix}.preview`,
      permission: "debug",
      summary:
        "Validate changes and inspect pass dependencies and resource lifetimes without drawing",
      input: s.object({ selection: s.optional(selection) }),
      run: ({ selection }) => graph.preview(selection),
    }),
  ];
  if (Object.keys(choices).length)
    operations.push(
      operation({
        id: `${prefix}.select`,
        permission: "write",
        summary: "Apply exposed choices together against the latest graph revision",
        input: s.object({ selection, revision: s.integer({ minimum: 1 }) }),
        run: ({ selection, revision }) => graph.select(selection, revision),
      }),
    );
  return operations;
}
