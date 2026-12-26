import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { globSync } from "node:fs";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

async function stage(root, manifest) {
  const dir = dirname(manifest);
  const spec = JSON.parse(await readFile(manifest, "utf8"));
  const dest = join(root, "node_modules", spec.name);
  await mkdir(dest, { recursive: true });
  await cp(manifest, join(dest, "package.json"));
  await cp(join(dir, "dist"), join(dest, "dist"), { recursive: true });
  return Object.keys(spec.exports).map((path) => spec.name + path.slice(1));
}

test("A strict TypeScript consumer can resolve the public ESM and declarations without sources", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "crystal-consumer-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const specs = await Promise.all(
    globSync("packages/*/package.json")
      .sort()
      .map((file) => stage(root, file)),
  );
  const imports = specs.flat().map((id, i) => `import * as pkg${i} from "${id}";`);
  assert.ok(imports.length > 0);
  await writeFile(join(root, "package.json"), JSON.stringify({ type: "module" }));
  await writeFile(join(root, "check.ts"), imports.join("\n"));
  const compiler = fileURLToPath(import.meta.resolve("typescript/bin/tsc"));
  try {
    execFileSync(
      process.execPath,
      [compiler, "--noEmit", "--strict", "--target", "es2023", "--module", "nodenext", "check.ts"],
      { cwd: root, encoding: "utf8" },
    );
  } catch (error) {
    assert.fail(error.stdout || error.message);
  }
  const file = join(root, "check.js");
  await writeFile(file, imports.filter((line) => !line.includes("/physics/worker")).join("\n"));
  execFileSync(process.execPath, [file], { cwd: root, encoding: "utf8" });
});
