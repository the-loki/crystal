import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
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

test("The size report measures independently imported features and excludes Node transports", () => {
  const rows = JSON.parse(execFileSync(process.execPath, ["scripts/size.mjs", "--json"]));
  const names = new Set(rows.map((row) => row.name));
  assert.equal(names.size, rows.length);
  for (const name of [
    "core",
    "math",
    "2d/ui",
    "view/motion",
    "view/reflections",
    "terrain/shadows",
    "resources/assets",
    "lights/baked/volume",
    "pages/texture",
    "physics/worker",
    "examples/tidelight",
  ])
    assert.ok(names.has(name), name);
  assert.ok(!names.has("agent/stdio") && !names.has("agent/dev/stdio"));
});

test("Opt-in subpaths stay out of their host's browser bundle", async (t) => {
  for (const [folder, feature, symbol] of [
    ["packages/render/2d", "ui", "UI"],
    ["packages/runtime/resources", "assets", "Assets"],
    ["packages/content/pages", "texture", "VirtualTexture"],
    ["packages/render/view", "motion", "MotionBlur"],
    ["packages/render/view", "reflections", "Reflections"],
    ["packages/lighting/lights", "baked", "bakeLightmap"],
    ["packages/world/sky", "aerial", "AerialClouds"],
    ["packages/world/sky", "aurora", "Aurora"],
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

test("Standalone cloud layers omit the solar corona and atmospheric scattering programs", async (t) => {
  const folder = "packages/world/sky";
  const sky = await consumer(t, folder);
  const base = await sky("", "Atmosphere");
  const programs = ["air", "corona", "transport"].map(
    (name) => `${folder}/src/atmosphere/${name}.ts`,
  );
  for (const path of programs) assert.ok(base.sources.includes(path), path);
  assert.ok(!base.sources.includes(`${folder}/src/clouds/shadows.ts`));
  const density = `${folder}/src/clouds/density.ts`;
  assert.ok(base.sources.includes(density));
  for (const [entry, symbol] of [
    ["/shadows", "CloudShadows"],
    ["/aerial", "AerialClouds"],
  ]) {
    const layer = await sky(entry, symbol);
    assert.ok(layer.sources.includes(density), symbol);
    if (entry === "/shadows") {
      for (const part of ["clouds/panorama", "clouds/cirrus", "atmosphere/medium"])
        assert.ok(
          !layer.sources.includes(`${folder}/src/${part}.ts`),
          `${symbol} includes ${part}`,
        );
    }
    for (const path of programs)
      assert.ok(!layer.sources.includes(path), `${symbol} includes ${path}`);
  }
});

test("A camera can be used without mesh generation or WebGPU", async (t) => {
  for (const name of ["content/geometry", "runtime/math"]) {
    const bundle = await consumer(t, `packages/${name}`);
    const camera = await bundle("", "camera");
    assert.deepEqual(camera.modules, ["math"]);
    assert.deepEqual(camera.vendor, []);
  }
});

test("A terrain application can omit mesh archives, virtual clusters and debug operations", async (t) => {
  const terrain = await consumer(t, "packages/world/terrain");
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
  const core = await measureEntry("packages/runtime/core/src/index.ts");
  assert.deepEqual(core.modules, ["core"]);
  const engine = await measureEntry("packages/runtime/engine/src/index.ts");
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
  assert.ok(game.sources.some((source) => source.startsWith("packages/render/2d/src/ui/")));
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

test("Registering a sky layer's controls omits the other layers' settings", async (t) => {
  const sky = await consumer(t, "packages/world/sky");
  const claimed = new Set();
  for (const name of ["sky", "aurora", "aerial", "cloudShadow"]) {
    const bundle = await sky("/agent", `${name}Operations`);
    const files = bundle.sources.filter(
      (path) => path.startsWith("packages/world/sky/src/") && path.endsWith("/agent.ts"),
    );
    assert.equal(files.length, 1, name);
    assert.ok(!claimed.has(files[0]), `${name}Operations also contains ${files[0]}`);
    claimed.add(files[0]);
  }
});

test("Rain ripples and ocean waves can be used independently", async (t) => {
  const water = await consumer(t, "packages/world/water");
  const rain = await water("", "rainRipplesWGSL");
  const waves = await water("", "waterWGSL");
  assert.ok(rain.sources.some((path) => path.endsWith("/rain.ts")));
  assert.ok(waves.sources.some((path) => path.endsWith("/breakers.ts")));
  assert.ok(!rain.sources.some((path) => path.endsWith("/breakers.ts")));
  assert.ok(!waves.sources.some((path) => path.endsWith("/rain.ts")));
});

test("A standard renderer can be bundled without optional lights, virtual pages, post or temporal providers", async () => {
  const rendering = await measureEntry("packages/render/renderer/src/index.ts");
  assert.deepEqual(rendering.modules, ["gpu", "graph", "renderer", "resources"]);
  assert.deepEqual(rendering.vendor, []);
});

test("The HDR view leaves fog, local lights, time history and remote operations in opt-in modules", async () => {
  const view = await measureEntry("packages/render/view/src/index.ts");
  assert.deepEqual(view.modules, ["gpu", "graph", "post", "renderer", "resources", "view"]);
  assert.deepEqual(view.vendor, []);
});

test("Composing a view from individual factories drops every unused screen effect", async (t) => {
  const bundle = await consumer(t, "packages/render/view");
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
