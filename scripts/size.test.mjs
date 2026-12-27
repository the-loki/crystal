import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { test } from "node:test";
import { measureEntry } from "./size.mjs";

async function consumer(t, folder) {
  const root = await mkdtemp(join(tmpdir(), "crystal-size-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const scope = join(root, "node_modules/@crystal");
  await mkdir(scope, { recursive: true });
  const id = basename(folder);
  await symlink(resolve(folder), join(scope, id), "junction");
  const entry = join(root, "main.mjs");
  return async (path, symbols = "*") => {
    const names = symbols === "*" ? "*" : `{ ${symbols} }`;
    await writeFile(entry, `export ${names} from "@crystal/${id}${path}";`);
    return measureEntry(entry);
  };
}

test("Opt-in subpaths stay out of their host's browser bundle", async (t) => {
  for (const [folder, feature, symbol] of [
    ["packages/2d", "ui", "UI"],
    ["packages/resources", "assets", "Assets"],
    ["packages/pages", "texture", "VirtualTexture"],
    ["packages/view", "motion", "MotionBlur"],
    ["packages/view", "reflections", "Reflections"],
    ["packages/lights", "baked", "bakeLightmap"],
  ]) {
    const bundle = await consumer(t, folder);
    const addon = await bundle(`/${feature}`, symbol);
    const base = await bundle("");
    const ships = (output) => output.sources.some((p) => p.startsWith(`${folder}/src/${feature}/`));
    assert.ok(ships(addon), symbol);
    assert.ok(!ships(base), feature);
    assert.ok(!addon.modules.includes("agent"), symbol);
    assert.deepEqual(addon.vendor, []);
  }
});

test("A camera can be used without mesh generation or WebGPU", async (t) => {
  for (const name of ["geometry", "math"]) {
    const bundle = await consumer(t, `packages/${name}`);
    const camera = await bundle("", "camera");
    assert.deepEqual(camera.modules, ["math"]);
    assert.deepEqual(camera.vendor, []);
  }
});

test("A terrain application can omit mesh archives, virtual clusters and debug operations", async (t) => {
  const terrain = await consumer(t, "packages/terrain");
  for (const [entry, symbol] of [
    ["", "createClipmap"],
    ["/shadows", "createTerrainShadows"],
  ]) {
    const bundle = await terrain(entry, symbol);
    assert.ok(bundle.modules.includes("terrain"));
    for (const id of ["agent", "streaming"]) assert.ok(!bundle.modules.includes(id), id);
    assert.deepEqual(bundle.vendor, []);
  }
});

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
  assert.ok(game.modules.includes("2d"));
  assert.ok(game.sources.some((source) => source.startsWith("packages/2d/src/ui/")));
  for (const id of game.modules) {
    assert.ok(
      [
        "2d",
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

test("Composing a view from individual factories drops every unused screen effect", async (t) => {
  const bundle = await consumer(t, "packages/view");
  for (const [factory, keep] of [
    ["createView", []],
    ["createView,createFog", ["fog"]],
    ["createView,createAmbientOcclusion", ["ao"]],
    ["createView,createTemporalUpscaler", ["taa"]],
    ["createStandardView", ["ao", "fog", "taa"]],
  ]) {
    const output = await bundle("/standard", factory);
    assert.deepEqual(
      output.modules.filter((id) => ["ao", "fog", "taa"].includes(id)),
      keep,
    );
    assert.deepEqual(output.vendor, []);
  }
});
