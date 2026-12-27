import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { publishOutput } from "./build.mjs";

test("Distributions contain the emitted module and declarations without stale files", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "crystal-output-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dir = join(root, ".build/runtime/core/src");
  const dist = join(root, "packages/runtime/core/dist");
  await mkdir(dir, { recursive: true });
  await mkdir(dist, { recursive: true });
  await writeFile(join(root, "packages/runtime/core/package.json"), '{"name":"@demo/core"}');
  await writeFile(join(dist, "stale.js"), "");
  await writeFile(join(dir, "index.d.ts"), "export declare const x: 1;");
  await writeFile(join(dir, "index.js"), "export const x = 1;");
  await publishOutput(root);
  assert.equal(await readFile(join(dist, "index.js"), "utf8"), "export const x = 1;");
  assert.equal(await readFile(join(dist, "index.d.ts"), "utf8"), "export declare const x: 1;");
  await assert.rejects(readFile(join(dist, "stale.js")), { code: "ENOENT" });
});
