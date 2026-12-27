import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { publicAPI } from "./api.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));

test("New packages expose static factories and aliases without executing their source", async (t) => {
  const tmp = await mkdtemp(join(tmpdir(), "crystal-api-"));
  t.after(() => rm(tmp, { recursive: true, force: true }));
  const folder = join(tmp, "packages/lighting/demo");
  await mkdir(folder, { recursive: true });
  await writeFile(join(tmp, "tsconfig.json"), '{"compilerOptions":{"types":[]}}');
  await writeFile(
    join(folder, "package.json"),
    '{"name":"@demo/sky","exports":{".":{"crystal":"./entry.ts"}}}',
  );
  await writeFile(
    join(folder, "entry.ts"),
    'throw Error("module was executed"); export {Data as Cloud} from "./data";',
  );
  await writeFile(
    join(folder, "data.ts"),
    "export class Data { static load(id:string){return new Data()} protected hide(){} }",
  );
  const api = publicAPI(tmp);
  const result = api.lookup("cloud.load");
  assert.equal(result.total, 1);
  assert.equal(result.items[0].kind, "static method");
  assert.equal(result.items[0].from, "@demo/sky");
  assert.match(result.items[0].signature, /id: string/);
  assert.equal(api.lookup("Cloud.hide").total, 0);
  assert.equal(api.lookup("Data").total, 0);
});

test("Offline discovery follows source exports and finds public members through re-exports", () => {
  const api = publicAPI(root);
  const entries = api.entries.map((e) => e.from);
  for (const entry of [
    "@crystal/engine",
    "@crystal/agent/stdio",
    "@crystal/agent/dev",
    "@crystal/agent/dev/stdio",
    "@crystal/resources/assets/agent",
    "@crystal/physics/worker",
  ])
    assert.ok(entries.includes(entry), entry);
  assert.equal(
    api.entries.find((row) => row.from === "@crystal/physics/worker").source,
    "packages/gameplay/physics/src/worker.ts",
  );
  const {
    items: [skin],
  } = api.lookup("gpuSkin", { from: "@crystal/gltf/gpu" });
  assert.match(skin.signature, /target: SkinTarget\): Deformation/);
  assert.doesNotMatch(skin.signature, /import\("\./);
  const result = api.lookup("world.singleton", { from: "@crystal/engine" });
  assert.equal(result.total, 1);
  const [hit] = result.items;
  assert.equal(hit.name, "World.singleton");
  assert.equal(hit.from, "@crystal/engine");
  assert.equal(hit.kind, "method");
  assert.match(hit.signature, /Component/);
  assert.match(hit.source, /^packages\/runtime\/core\/src\/world.ts:\d+$/);
  assert.equal(api.lookup("World.#structuralEdit").total, 0);
  assert.equal(api.lookup("Renderer.prepare").total, 0);
  assert.equal(api.lookup("serveStdio").items[0].from, "@crystal/agent/stdio");
  assert.equal(api.lookup("GameOptions").items[0].kind, "type");
  assert.match(api.lookup("schema.integer").items[0].signature, /Schema<number>/);
});

test("Entry pages cover each declared export without leaking nested details", () => {
  const api = publicAPI(root);
  for (const { from, exports } of api.entries) {
    const names = new Set();
    let offset = 0;
    do {
      const page = api.lookup("", { from, offset });
      assert.equal(page.total, exports, from);
      assert.ok(page.items.length <= 8);
      for (const row of page.items) {
        assert.ok(row.signature.length <= 240);
        assert.equal(row.from, from);
        names.add(row.name);
      }
      offset = page.next;
    } while (offset !== undefined);
    assert.equal(names.size, exports, from);
  }
  for (const offset of [-1, 1.5, Number.NaN]) assert.throws(() => api.lookup("frame", { offset }));
  assert.throws(() => api.lookup("step", { from: "@crystal/missing" }));
});
