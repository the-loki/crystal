import { operation, schema as s } from "@crystal/agent";
import { aoOperations } from "@crystal/ao/agent";
import { fogOperations } from "@crystal/fog/agent";
import { graphOperations } from "@crystal/graph/agent";
import { exposureOperations, filmOperations } from "@crystal/post/agent";
import { taaOperations } from "@crystal/taa/agent";
import type { SceneView } from "./index.ts";
import type { SurfaceInspector } from "./inspection.ts";

export function viewOperations(view: SceneView, prefix = "view") {
  const { temporal, fog, ao } = view;
  return [
    ...graphOperations(view.graph, `${prefix}.graph`),
    ...exposureOperations(view.post, `${prefix}.exposure`),
    ...(view.post.grade ? filmOperations(view.post.grade, `${prefix}.grade`) : []),
    ...(ao ? aoOperations(ao, `${prefix}.ao`, (options) => view.overrideAO(options)) : []),
    ...(fog ? fogOperations(fog, `${prefix}.fog`, (options) => view.overrideFog(options)) : []),
    ...(temporal
      ? taaOperations(temporal, `${prefix}.${"resolveTo" in temporal ? "tsr" : "taa"}`)
      : []),
  ];
}

export function inspectionOperations(inspector: SurfaceInspector, prefix = "inspection") {
  return [
    operation({
      id: `${prefix}.stats`,
      permission: "read",
      summary: "Read active surface channel, comparison split, logarithmic range and bytes.",
      input: s.object({}),
      run: () => inspector.inspect(),
    }),
    operation({
      id: `${prefix}.set`,
      permission: "write",
      summary:
        "Inspect a surface channel on the right. Set the retained fraction, distance limit and indirect or motion gain. Off removes the pass.",
      input: s.object({
        mode: s.optional(s.enum(inspector.modes)),
        split: s.optional(s.number({ minimum: 0, maximum: 1 })),
        range: s.optional(s.number({ minimum: 1, maximum: 1e6 })),
        gain: s.optional(s.number({ minimum: 0.01, maximum: 1000 })),
      }),
      run: (options) => {
        inspector.configure(options);
        return inspector.inspect();
      },
    }),
  ];
}
