import assert from "node:assert/strict";
import { test } from "node:test";
import { build } from "esbuild";
import { Catalog, operation, schema as s } from "../packages/runtime/agent/src/index.ts";
import { allowedRequest, options, restrict } from "./agent.mjs";

test("Default browser imports exclude the optional developer bridge", async () => {
  for (const path of [
    "packages/runtime/agent/src/index.ts",
    "packages/runtime/engine/src/index.ts",
  ]) {
    const bundle = await build({
      entryPoints: [path],
      bundle: true,
      platform: "browser",
      format: "esm",
      conditions: ["crystal"],
      metafile: true,
      write: false,
    });
    const debug = Object.keys(bundle.metafile.inputs).filter((file) =>
      /agent\/src\/(dev|dev-stdio|live|restrict|pairing)\.ts$/.test(file),
    );
    assert.deepEqual(debug, []);
  }
});

test("A local transport failure stays distinct from a hidden operation", async () => {
  const unavailable = {
    ok: false,
    error: { code: "EXECUTION_FAILED", message: "Pair the developer session." },
  };
  const agent = restrict({ describe: async () => unavailable }, ["read"]);
  assert.deepEqual(await agent.describe("demo.action"), unavailable);
  assert.deepEqual(await agent.invoke("demo.action"), unavailable);
});

function entry(id, permission, run = () => id) {
  return operation({ id, summary: "Operation", permission, input: s.object({}), run });
}

test("Only known scene names and explicit local grants are accepted", () => {
  const names = ["demo"];
  for (const args of [
    [],
    ["other"],
    ["../demo"],
    ["demo/"],
    ["demo", "--external"],
    ["--write", "demo"],
    ["demo", "--write=false"],
    ["demo", "--gpu-timing"],
    ["demo", "--gpu-timing", "--write"],
  ])
    assert.throws(() => options(args, names));
  assert.deepEqual(options(["demo"], names), { name: "demo", grants: ["read"] });
  assert.deepEqual(options(["demo", "--write", "--debug"], names), {
    name: "demo",
    grants: ["read", "write", "debug"],
  });
  assert.deepEqual(options(["demo", "--debug", "--gpu-timing"], names), {
    name: "demo",
    grants: ["read", "debug"],
    gpuTiming: true,
  });
});

test("The browser only loads the selected scene from the temporary server", () => {
  const origin = "http://127.0.0.1:43210";
  const allow = (url, method = "GET") => allowedRequest(origin, "demo", url, method);
  assert.ok(allow(`${origin}/demo/?paused`));
  assert.ok(allow(`${origin}/demo/assets/sky.png`, "HEAD"));
  assert.ok(!allow(`${origin}/second/`));
  assert.ok(!allow(`${origin}/demo/main.js`, "POST"));
  assert.ok(!allow("http://127.0.0.1:43211/demo/"));
  assert.ok(!allow("https://example.org/demo/"));
});

test("A restricted bridge pages over hidden operations and never advertises or executes them", async () => {
  const catalog = new Catalog();
  const grants = ["read", "write", "debug", "external"];
  catalog.install([
    entry("a", "write"),
    entry("b", "read"),
    entry("c", "debug"),
    entry("d", "read"),
    entry("e", "external"),
  ]);
  const source = catalog.connect(grants);
  const safe = restrict(source, ["read"]);
  const first = await safe.search({ limit: 1 });
  assert.deepEqual(
    first.value.items.map((op) => op.id),
    ["b"],
  );
  const second = await safe.search({ limit: 1, cursor: first.value.nextCursor });
  assert.deepEqual(
    second.value.items.map((op) => op.id),
    ["d"],
  );
  assert.equal(second.value.nextCursor, undefined);
  assert.deepEqual(
    (await safe.search()).value.items.map((op) => op.id),
    ["b", "d"],
  );
  assert.equal((await safe.invoke("b")).value, "b");
  for (const id of ["a", "c", "e"]) {
    assert.equal((await safe.describe(id)).error.code, "NOT_FOUND");
    assert.equal((await safe.invoke(id)).error.code, "NOT_FOUND");
  }
  assert.deepEqual(
    catalog.history().map((row) => row.id),
    ["b"],
  );
});

test("A module replacement cannot use an earlier read authorization to execute a write", async () => {
  const catalog = new Catalog();
  const source = catalog.connect(["read", "write"]);
  let writes = 0;
  const remove = catalog.install([entry("sample", "read")]);
  const bridge = restrict(
    {
      ...source,
      describe: async (id) => {
        const detail = source.describe(id);
        remove();
        catalog.install([entry("sample", "write", () => ++writes)]);
        return detail;
      },
    },
    ["read"],
  );
  assert.equal((await bridge.invoke("sample")).error.code, "STALE_REVISION");
  assert.equal(writes, 0);
});

test("A temporal preview can be enabled without granting write or debug access", () => {
  const names = ["momiji", "tidelight"];
  assert.deepEqual(options(["momiji", "--taa"], names), {
    name: "momiji",
    grants: ["read"],
    taa: true,
  });
  assert.deepEqual(options(["momiji", "--taa", "--debug", "--gpu-timing"], names), {
    name: "momiji",
    grants: ["read", "debug"],
    taa: true,
    gpuTiming: true,
  });
  assert.throws(() => options(["tidelight", "--taa"], names));
});

test("Upscaling can be selected only for a supported preview and cannot be combined with TAA", () => {
  const names = ["momiji", "tidelight"];
  assert.deepEqual(options(["momiji", "--tsr"], names), {
    name: "momiji",
    grants: ["read"],
    tsr: true,
  });
  assert.throws(() => options(["momiji", "--taa", "--tsr"], names));
  assert.throws(() => options(["tidelight", "--tsr"], names));
});
