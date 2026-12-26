import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { serve } from "./server.mjs";

test("A preview serves only selected examples, including the isolation headers needed by Workers", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "crystal-preview-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, "lab"));
  await writeFile(join(root, "lab", "index.html"), "<h1>Lab</h1>");
  await writeFile(join(root, "lab", "worker.js"), "export default 1;");
  const host = await serve(root, 0);
  t.after(() => host.close());
  const response = await fetch(`${host.url}/lab/?paused`);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "<h1>Lab</h1>");
  assert.equal(response.headers.get("cross-origin-opener-policy"), "same-origin");
  const worker = await fetch(`${host.url}/lab/worker.js`);
  assert.equal(worker.headers.get("cross-origin-embedder-policy"), "require-corp");
  assert.match(worker.headers.get("content-type"), /javascript/);
  assert.equal((await fetch(`${host.url}/lab/secret`)).status, 404);
  assert.equal((await fetch(`${host.url}/lab/`, { method: "POST" })).status, 405);
});
