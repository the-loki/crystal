import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { buildExamples } from "./examples.mjs";

test("Standalone examples include private assets and leave out all unused runtime code", async (t) => {
  const tmp = await mkdtemp(join(tmpdir(), "crystal-example-"));
  t.after(() => rm(tmp, { recursive: true, force: true }));
  const source = join(tmp, "examples", "scene");
  await mkdir(join(source, "assets"), { recursive: true });
  await writeFile(join(source, "main.ts"), "const x: number=1;console.log(x)");
  await writeFile(join(source, "index.html"), "<script src='./main.js'></script>");
  await writeFile(join(source, "assets", "title.svg"), "<svg/>");
  await writeFile(join(source, "package.json"), '{"private":true}');
  await buildExamples(join(tmp, "dist"), { root: tmp });
  const out = join(tmp, "dist", "scene");
  assert.deepEqual((await readdir(out)).sort(), ["assets", "index.html", "main.js"]);
  assert.equal(await readFile(join(out, "assets/title.svg"), "utf8"), "<svg/>");
  assert.match(await readFile(join(out, "main.js"), "utf8"), /console.log\(1\)/);
});

test("Building one scene keeps the gallery and other example assets out of its preview server", async (t) => {
  const tmp = await mkdtemp(join(tmpdir(), "crystal-one-scene-"));
  t.after(() => rm(tmp, { recursive: true, force: true }));
  await buildExamples(tmp, { names: ["tidelight"] });
  assert.deepEqual(await readdir(tmp), ["tidelight"]);
});
