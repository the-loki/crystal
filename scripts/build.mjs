import { execFileSync } from "node:child_process";
import { cp, rm } from "node:fs/promises";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { workspacePackages } from "./workspace.mjs";

export async function publishOutput(root) {
  for (const { dir } of workspacePackages(root)) {
    const path = relative(join(root, "packages"), dir);
    const target = join(dir, "dist");
    await rm(target, { recursive: true, force: true });
    await cp(join(root, ".build", path, "src"), target, { recursive: true });
  }
}

if (import.meta.main) {
  const root = fileURLToPath(new URL("../", import.meta.url));
  await rm(join(root, ".build"), { recursive: true, force: true });
  const compiler = fileURLToPath(import.meta.resolve("typescript/bin/tsc"));
  execFileSync(process.execPath, [compiler, "-p", "tsconfig.build.json"], {
    cwd: root,
    stdio: "inherit",
  });
  await publishOutput(root);
}
