import { aoOperations } from "@crystal/ao/agent";
import { fogOperations } from "@crystal/fog/agent";
import { graphOperations } from "@crystal/graph/agent";
import { exposureOperations, filmOperations } from "@crystal/post/agent";
import { taaOperations } from "@crystal/taa/agent";
import type { SceneView } from "./index.ts";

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
