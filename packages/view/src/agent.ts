import { fogOperations } from "@crystal/fog/agent";
import { graphOperations } from "@crystal/graph/agent";
import { exposureOperations } from "@crystal/post/agent";
import { taaOperations } from "@crystal/taa/agent";
import type { SceneView } from "./index.ts";

export function viewOperations(view: SceneView, prefix = "view") {
  const { temporal, fog } = view;
  return [
    ...graphOperations(view.graph, `${prefix}.graph`),
    ...exposureOperations(view.post, `${prefix}.exposure`),
    ...(fog ? fogOperations(fog, `${prefix}.fog`, (options) => view.overrideFog(options)) : []),
    ...(temporal
      ? taaOperations(temporal, `${prefix}.${"resolveTo" in temporal ? "tsr" : "taa"}`)
      : []),
  ];
}
