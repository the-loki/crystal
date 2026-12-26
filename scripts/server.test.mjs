import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createConnection } from "node:net";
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

test("preview shutdown releases browser preconnections with no HTTP request", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "crystal-preview-idle-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const host = await serve(dir, 0);
  const socket = createConnection(Number(new URL(host.url).port), "127.0.0.1");
  try {
    await once(socket, "connect");
    const closed = host.close();
    const deadline = new Promise((_, reject) =>
      setTimeout(() => reject(Error("shutdown stalled")), 700).unref(),
    );
    await Promise.race([closed, deadline]);
  } finally {
    socket.destroy();
  }
});
