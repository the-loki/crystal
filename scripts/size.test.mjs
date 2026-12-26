import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { measureEntry } from "./size.mjs";

test("Simulation runs independently and the standard engine leaves out optional game modules", async () => {
  const core = await measureEntry("packages/core/src/index.ts");
  assert.deepEqual(core.modules, ["core"]);
  const engine = await measureEntry("packages/engine/src/index.ts");
  assert.deepEqual(engine.modules, ["agent", "core", "engine", "gpu", "graph", "resources"]);
  for (const sample of [engine, core]) {
    assert.ok(sample.gzip > 0 && sample.gzip < sample.bytes);
    assert.deepEqual(sample.vendor, []);
  }
});

test("The 2D game excludes 3D rendering, streaming, physics and vendor code", async () => {
  const game = await measureEntry("examples/tidelight/main.ts");
  assert.deepEqual(game.vendor, []);
  assert.ok(game.modules.includes("ui") && game.modules.includes("2d"));
  for (const id of game.modules) {
    assert.ok(
      [
        "2d",
        "ui",
        "engine",
        "core",
        "agent",
        "audio",
        "gpu",
        "graph",
        "input",
        "resources",
        "effects",
      ].includes(id),
      `Unexpected runtime dependency ${id}`,
    );
  }
});

test("A standard renderer can be bundled without optional lights, virtual pages, post or temporal providers", async () => {
  const rendering = await measureEntry("packages/renderer/src/index.ts");
  assert.deepEqual(rendering.modules, ["gpu", "graph", "renderer", "resources"]);
  assert.deepEqual(rendering.vendor, []);
});

test("The HDR view leaves fog, local lights, time history and remote operations in opt-in modules", async () => {
  const view = await measureEntry("packages/view/src/index.ts");
  assert.deepEqual(view.modules, ["gpu", "graph", "post", "renderer", "resources", "view"]);
  assert.deepEqual(view.vendor, []);
});

test("Composing a view from individual factories drops every unused screen effect", async () => {
  const root = await mkdtemp("packages/view/.size-");
  const path = join(root, "app.mjs");
  try {
    for (const [factory, keep] of [
      ["createView", []],
      ["createView,createFog", ["fog"]],
      ["createView,createAmbientOcclusion", ["ao"]],
      ["createView,createTemporalUpscaler", ["taa"]],
      ["createStandardView", ["ao", "fog", "taa"]],
    ]) {
      await writeFile(path, `export { ${factory} } from "@crystal/view/standard";`);
      const output = await measureEntry(path);
      assert.deepEqual(
        output.modules.filter((id) => ["ao", "fog", "taa"].includes(id)),
        keep,
      );
      assert.deepEqual(output.vendor, []);
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
