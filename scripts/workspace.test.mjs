import assert from "node:assert/strict";
import { basename } from "node:path";
import { test } from "node:test";
import { workspacePackages } from "./workspace.mjs";

test("Workspace packages install in dependency order, including peers and test tools", () => {
  const graph = new Map();
  for (const { dir, manifest: spec } of workspacePackages()) {
    assert.equal(spec.name, `@crystal/${basename(dir)}`, dir);
    const deps = { ...spec.dependencies, ...spec.peerDependencies, ...spec.devDependencies };
    const local = Object.keys(deps).filter((id) => id.startsWith("@crystal/"));
    for (const id of local) assert.equal(deps[id], "workspace:*", dir);
    assert.ok(!graph.has(spec.name), dir);
    graph.set(spec.name, local);
  }
  assert.ok(graph.has("@crystal/engine"));
  const visited = new Set();
  function visit(id, path) {
    if (visited.has(id)) return;
    const route = [...path, id];
    assert.ok(graph.has(id), `Missing package in ${route.join(" → ")}`);
    assert.ok(!path.includes(id), `Circular dependency in ${route.join(" → ")}`);
    for (const child of graph.get(id)) visit(child, route);
    visited.add(id);
  }
  for (const id of graph.keys()) visit(id, []);
});
