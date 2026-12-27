import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { test } from "node:test";

test("Workspace packages install in dependency order, including peers and test tools", () => {
  const graph = new Map();
  for (const file of globSync("packages/*/package.json")) {
    const spec = JSON.parse(readFileSync(file, "utf8"));
    const deps = { ...spec.dependencies, ...spec.peerDependencies, ...spec.devDependencies };
    const local = Object.keys(deps).filter((id) => id.startsWith("@crystal/"));
    for (const id of local) assert.equal(deps[id], "workspace:*", file);
    assert.ok(!graph.has(spec.name), file);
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
