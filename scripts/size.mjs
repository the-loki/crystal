import { globSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";
import { workspacePackages } from "./workspace.mjs";

function sizes(code) {
  return { bytes: code.length, gzip: gzipSync(code).length };
}

export async function measureEntry(path) {
  const result = await build({
    entryPoints: [path],
    format: "esm",
    platform: "browser",
    target: "es2023",
    bundle: true,
    conditions: ["crystal"],
    minify: true,
    metafile: true,
    legalComments: "eof",
    write: false,
  });
  const output = result.outputFiles[0].contents;
  const [meta] = Object.values(result.metafile.outputs);
  const sources = [];
  const modules = new Set();
  const vendor = [];
  for (const [input, { bytesInOutput }] of Object.entries(meta.inputs)) {
    if (!bytesInOutput) continue;
    const source = input.replaceAll("\\", "/");
    if (source.includes("node_modules/")) vendor.push(source);
    else if (source.startsWith("packages/")) {
      sources.push(source);
      modules.add(source.split("/")[2]);
    }
  }
  return { ...sizes(output), modules: [...modules].sort(), sources, vendor };
}

async function report() {
  const entries = globSync("examples/*/main.ts")
    .sort()
    .map((path) => ({
      name: `examples/${basename(dirname(path))}`,
      path,
    }));
  for (const { dir, manifest } of workspacePackages()) {
    for (const [key, target] of Object.entries(manifest.exports)) {
      if (key.endsWith("/stdio")) continue;
      entries.push({ name: basename(dir) + key.slice(1), path: join(dir, target.crystal) });
    }
  }
  const rows = await Promise.all(
    entries.map(async ({ name, path }) => {
      const { bytes, gzip, modules, vendor } = await measureEntry(path);
      const own = name.split("/")[0];
      return { name, bytes, gzip, dependencies: modules.filter((item) => item !== own), vendor };
    }),
  );
  for (const name of ["jolt-physics.wasm-compat.js", "jolt-physics.multithread.wasm-compat.js"]) {
    const code = await readFile(`packages/gameplay/physics/node_modules/jolt-physics/dist/${name}`);
    rows.push({ name, ...sizes(code), dependencies: [], vendor: [name] });
  }
  return rows;
}

if (import.meta.main) {
  const rows = await report();
  if (process.argv.includes("--json")) console.log(JSON.stringify(rows, null, 2));
  else
    console.table(
      rows.map(({ name, bytes, gzip, dependencies }) => ({
        name,
        bytes,
        gzip,
        dependencies: dependencies.join(" "),
      })),
    );
}
