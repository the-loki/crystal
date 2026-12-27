import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { basename, dirname, join, relative, sep } from "node:path";
import { test } from "node:test";
import ts from "typescript";
import { workspacePackages } from "./workspace.mjs";

function localNames(dependencies) {
  return Object.keys(dependencies)
    .filter((id) => id.startsWith("@crystal/"))
    .sort();
}

test("The workspace includes every package manifest", () => {
  const folders = globSync("packages/**/package.json", {
    exclude: ["**/node_modules/**", "**/dist/**"],
  }).map(dirname);
  assert.deepEqual(
    workspacePackages()
      .map(({ dir }) => dir)
      .sort(),
    folders.sort(),
  );
});

function localImports(dir, folder) {
  const used = new Set();
  const root = join(dir, folder);
  for (const file of globSync("**/*.{ts,mjs}", { cwd: root })) {
    const path = join(root, file);
    const source = ts.preProcessFile(readFileSync(path, "utf8"), true, true);
    for (const { fileName } of source.importedFiles) {
      if (fileName.startsWith("@crystal/")) used.add(fileName.split("/", 2).join("/"));
      if (!fileName.startsWith(".")) continue;
      const target = join(dirname(path), fileName);
      if (!relative(dir, target).startsWith(`..${sep}`)) continue;
      const [group, name, subdir] = relative("packages", target).split(sep);
      if (group === ".." && folder === "test") continue;
      assert.ok(folder === "test" && subdir === "test", `${path} imports ${fileName}`);
      used.add(`@crystal/${name}`);
    }
  }
  return used;
}

test("Workspace dependencies match direct imports, including shared test fixtures", () => {
  for (const { dir, manifest } of workspacePackages()) {
    const runtime = localImports(dir, "src");
    runtime.delete(manifest.name);
    const declared = { ...manifest.dependencies, ...manifest.peerDependencies };
    assert.deepEqual([...runtime].sort(), localNames(declared), dir);
    const all = new Set([...runtime, ...localImports(dir, "test")]);
    all.delete(manifest.name);
    assert.deepEqual(
      [...all].sort(),
      localNames({ ...declared, ...manifest.devDependencies }),
      dir,
    );
  }
});

test("Workspace packages install in dependency order, including peers and test tools", () => {
  const graph = new Map();
  for (const { dir, manifest: spec } of workspacePackages()) {
    assert.equal(spec.name, `@crystal/${basename(dir)}`, dir);
    const deps = { ...spec.dependencies, ...spec.peerDependencies, ...spec.devDependencies };
    const local = localNames(deps);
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
