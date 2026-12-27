import { existsSync, globSync } from "node:fs";
import { cp, mkdir, readFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";

export function scenes(root = process.cwd()) {
  return globSync("examples/*/main.ts", { cwd: root })
    .map((path) => basename(dirname(path)))
    .sort();
}

async function staticFiles(source, out, files) {
  await mkdir(out, { recursive: true });
  for (const file of files) {
    const path = join(source, file);
    if (existsSync(path)) await cp(path, join(out, file), { recursive: true });
  }
}

async function bundle(root, source, out) {
  const name = basename(source);
  const { dependencies } = JSON.parse(await readFile(join(source, "package.json"), "utf8"));
  const physics = dependencies?.["@crystal/physics"];
  const entryPoints = { main: join(source, "main.ts") };
  if (dependencies?.["@crystal/scenery"])
    entryPoints["probe-worker"] = join(root, "examples/scenery/probe-worker.ts");
  if (physics)
    entryPoints["physics-worker"] = join(root, "packages/gameplay/physics/src/worker.ts");
  const result = await build({
    entryPoints,
    outdir: out,
    format: "esm",
    platform: "browser",
    target: "es2023",
    bundle: true,
    conditions: ["crystal"],
    minify: true,
    metafile: true,
    legalComments: "eof",
  });
  await staticFiles(source, out, ["index.html", "assets", "style.css"]);
  if (physics) {
    const jolt = join(root, "packages/gameplay/physics/node_modules/jolt-physics");
    await cp(
      join(jolt, "dist/jolt-physics.wasm-compat.js"),
      join(out, "jolt-physics.wasm-compat.js"),
    );
    await cp(join(jolt, "LICENSE"), join(out, "JOLT-LICENSE.txt"));
  }
  const code = await readFile(join(out, "main.js"));
  return {
    name,
    bytes: code.length,
    gzip: gzipSync(code).length,
    inputs: Object.keys(result.metafile.inputs),
  };
}

export async function buildExamples(
  directory,
  { root = process.cwd(), names = scenes(root) } = {},
) {
  const out = resolve(directory);
  const examples = join(root, "examples");
  const available = scenes(root);
  if (available.every((name) => names.includes(name))) {
    await staticFiles(examples, out, [
      "index.html",
      "previews",
      "style.css",
      "gallery.js",
      "watch.js",
      "replays",
    ]);
    if (available.includes("heliograph")) {
      const source = join(examples, "heliograph");
      await cp(
        join(source, "survey/assignments.json"),
        join(out, "replays/heliograph-assignments.json"),
      );
      await cp(join(source, "tour/reel.json"), join(out, "replays/heliograph-reel.json"));
    }
  }
  return Promise.all(
    names.map((name) => {
      if (!available.includes(name)) throw Error(`Unknown scene ${name}`);
      return bundle(root, join(examples, name), join(out, name));
    }),
  );
}

if (import.meta.main) {
  const rows = await buildExamples("dist");
  if (!rows.length) throw Error("No examples found");
  console.table(rows.map(({ name, bytes, gzip }) => ({ name, bytes, gzip })));
}
