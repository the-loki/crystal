import { globSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { basename, dirname } from "node:path";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";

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
      modules.add(source.split("/")[1]);
    }
  }
  return { ...sizes(output), modules: [...modules].sort(), sources, vendor };
}

async function report() {
  const entries = globSync(["packages/*/src/index.ts", "examples/*/main.ts"]).sort();
  entries.push("packages/physics/src/worker.ts");
  const rows = await Promise.all(
    entries.map(async (path) => {
      const id = basename(dirname(path));
      const entry = id === "src" ? basename(dirname(dirname(path))) : `examples/${id}`;
      const name = path.endsWith("worker.ts") ? "physics/worker" : entry;
      const { bytes, gzip, modules, vendor } = await measureEntry(path);
      return { name, bytes, gzip, dependencies: modules.filter((item) => item !== name), vendor };
    }),
  );
  for (const name of ["jolt-physics.wasm-compat.js", "jolt-physics.multithread.wasm-compat.js"]) {
    const code = await readFile(`packages/physics/node_modules/jolt-physics/dist/${name}`);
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
